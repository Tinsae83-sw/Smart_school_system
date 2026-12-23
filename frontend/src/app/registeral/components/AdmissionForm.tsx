"use client";

import { useCallback, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { admissionsApi } from "@/lib/api";
import { normalizePhone } from "@/lib/validation";
import { cardClass } from "./shared";
import {
  AcademicStep, ContactStep, DocumentsStep, FormState, GuardianStep,
  PersonalStep, ReviewStep, validatePhotoFile, validateStepFields,
} from "./steps";
import { StagedDocument } from "./DocumentUploadCard";

const STEPS = ["Personal", "Academic", "Guardian", "Contact", "Documents", "Review"];

const initialDocuments = (): StagedDocument[] => [
  { key: "birth", documentType: "BIRTH_CERTIFICATE", label: "Birth Certificate", required: true, file: null },
  { key: "prev", documentType: "PREVIOUS_CERTIFICATE", label: "Previous Academic Certificate / Report Card", required: false, file: null },
  { key: "transcript", documentType: "TRANSCRIPT", label: "Academic Transcript (optional)", required: false, file: null },
  { key: "transfer", documentType: "TRANSFER_CERTIFICATE", label: "Transfer Certificate", required: false, file: null },
  { key: "other", documentType: "OTHER", label: "Additional Supporting Document", required: false, file: null },
];

function initialForm(): FormState {
  return {
    first_name: "", middle_name: "", last_name: "",
    gender: "", date_of_birth: "", place_of_birth: "", nationality: "",
    student_phone: "", student_email: "",
    current_class_id: "", admission_type: "NEW_ADMISSION",
    grade_level: "", stream: "",
    previous_school_name: "", previous_grade: "", previous_academic_year: "", transfer_date: "",
    home_address: "", emergency_contact_name: "", emergency_contact_phone: "",
    photo: null,
    guardians: [{ first_name: "", middle_name: "", last_name: "", relationship: "Father", email: "", phone_number: "" }],
    declaration: false,
  };
}

export default function AdmissionForm() {
  const [form, setFormState] = useState<FormState>(initialForm);
  const [documents, setDocuments] = useState<StagedDocument[]>(initialDocuments);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<{ id: number; number: string; uploaded: number; failed: number; photoOk: boolean | null } | null>(null);

  const set = useCallback((patch: Partial<FormState>) => {
    setFormState(f => ({ ...f, ...patch }));
    setFieldErrors(prev => {
      const next = { ...prev };
      for (const key of Object.keys(patch)) {
        delete next[key];
        if (key === "guardians") {
          for (const k of Object.keys(next)) if (k.startsWith("guardian_")) delete next[k];
        }
      }
      return next;
    });
  }, []);
  const setDocument = useCallback((doc: StagedDocument) => {
    setDocuments(ds => ds.map(d => (d.key === doc.key ? doc : d)));
  }, []);

  /** Non-field (banner-level) checks for the current step. */
  function validateStep(): string {
    if (step === 0 && form.photo) {
      const photoErr = validatePhotoFile(form.photo);
      if (photoErr) return photoErr;
    }
    if (step === 2) {
      if (form.guardians.every(g => !g.email && !g.phone_number))
        return "At least one guardian needs an email or phone number so their account can be created.";
    }
    if (step === 4) {
      const birth = documents.find(d => d.documentType === "BIRTH_CERTIFICATE");
      if (form.admission_type === "TRANSFER") {
        const transfer = documents.find(d => d.documentType === "TRANSFER_CERTIFICATE");
        const prev = documents.find(d => d.documentType === "PREVIOUS_CERTIFICATE");
        if (!transfer?.file) return "Transfer students must upload a Transfer Certificate.";
        if (!prev?.file) return "Transfer students must upload a Previous Academic Certificate.";
      }
      if (!birth?.file) return "The Birth Certificate is required.";
      for (const d of documents) {
        if (d.file && !["pdf", "jpg", "jpeg", "png"].includes(d.file.name.split(".").pop()?.toLowerCase() || ""))
          return `${d.label}: only PDF, JPG, JPEG, PNG allowed.`;
        if (d.file && d.file.size > 5 * 1024 * 1024) return `${d.label}: file must be 5 MB or smaller.`;
      }
    }
    if (step === 5 && !form.declaration) return "You must accept the declaration to submit.";
    return "";
  }

  /** Runs field-level validation for the current step plus banner checks. */
  function validateCurrent(): boolean {
    const errors = validateStepFields(step, form);
    setFieldErrors(errors);
    const banner = validateStep();
    setError(banner);
    return Object.keys(errors).length === 0 && !banner;
  }

  async function submit() {
    if (!validateCurrent()) return;
    setSubmitting(true);
    setError("");
    try {
      const payload = {
        student: {
          first_name: form.first_name,
          middle_name: form.middle_name || undefined,
          last_name: form.last_name,
          gender: form.gender,
          date_of_birth: form.date_of_birth,
          place_of_birth: form.place_of_birth || undefined,
          nationality: form.nationality || undefined,
          student_phone: normalizePhone(form.student_phone) || undefined,
          student_email: form.student_email.trim().toLowerCase() || undefined,
          home_address: form.home_address || undefined,
          emergency_contact_name: form.emergency_contact_name || undefined,
          emergency_contact_phone: normalizePhone(form.emergency_contact_phone) || undefined,
        },
        academic: {
          grade_level: Number(form.grade_level),
          stream: form.stream,
          admission_type: form.admission_type,
          previous_school_name: form.previous_school_name || undefined,
          previous_grade: form.previous_grade || undefined,
          previous_academic_year: form.previous_academic_year || undefined,
          transfer_date: form.transfer_date || undefined,
        },
        guardians: form.guardians.map(g => ({
          first_name: g.first_name,
          middle_name: g.middle_name,
          last_name: g.last_name,
          relationship: g.relationship,
          email: g.email.trim().toLowerCase() || undefined,
          phone_number: normalizePhone(g.phone_number) || undefined,
        })),
        declaration_accepted: form.declaration,
      };

      const res = await admissionsApi.post("/applications", payload);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || "Submission failed.");
        return;
      }

      const applicationId = data.data.application_id;
      const applicationNumber = data.data.application_number;

      // Upload staged documents
      setUploading(true);
      let uploaded = 0;
      let failed = 0;
      for (const doc of documents) {
        if (!doc.file) continue;
        const fd = new FormData();
        fd.append("file", doc.file);
        fd.append("document_type", doc.documentType);
        const up = await admissionsApi.upload(`/applications/${applicationId}/documents`, fd);
        if (up.ok) uploaded += 1; else failed += 1;
      }

      // Upload student photo (optional)
      let photoOk: boolean | null = null;
      if (form.photo) {
        const fd = new FormData();
        fd.append("file", form.photo);
        const up = await admissionsApi.upload(`/applications/${applicationId}/photo`, fd);
        photoOk = up.ok;
      }

      setResult({ id: applicationId, number: applicationNumber, uploaded, failed, photoOk });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
      setUploading(false);
    }
  }

  if (result) {
    return (
      <main className="min-h-screen bg-slate-100 dark:bg-slate-900 flex items-center justify-center px-6 py-12">
        <div className={`${cardClass} max-w-lg w-full p-8 text-center`}>
          <CheckCircle2 className="h-14 w-14 text-emerald-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Application submitted</h1>
          <p className="mt-2 text-slate-500 dark:text-slate-400">
            Application <strong className="font-mono">{result.number}</strong> is pending review.
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {result.uploaded} document(s) uploaded{result.failed > 0 ? `, ${result.failed} failed — re-upload from the admin panel` : ""}.
          </p>
          {result.photoOk === false && (
            <p className="mt-1 text-sm text-amber-600">Student photo failed to upload — re-upload it from the application detail.</p>
          )}
          <div className="mt-6 flex flex-col gap-3">
            <button
              onClick={() => { setFormState(initialForm()); setDocuments(initialDocuments()); setResult(null); setStep(0); }}
              className="rounded-2xl border border-slate-300 dark:border-slate-600 px-5 py-3 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              Register another student
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 dark:bg-slate-900 px-6 py-10">
      <div className="max-w-3xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Student Admission Registration</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Step {step + 1} of {STEPS.length}: {STEPS[step]}</p>
        </div>

        <div className="flex gap-2 mb-6">
          {STEPS.map((s, i) => (
            <div key={s} className={`h-2 flex-1 rounded-full ${i <= step ? "bg-orange-500" : "bg-slate-200 dark:bg-slate-700"}`} />
          ))}
        </div>

        <div className={`${cardClass} p-6`}>
          {step === 0 && <PersonalStep form={form} set={set} errors={fieldErrors} />}
          {step === 1 && <AcademicStep form={form} set={set} errors={fieldErrors} />}
          {step === 2 && <GuardianStep form={form} set={set} errors={fieldErrors} />}
          {step === 3 && <ContactStep form={form} set={set} errors={fieldErrors} />}
          {step === 4 && <DocumentsStep documents={documents} setDocument={setDocument} />}
          {step === 5 && <ReviewStep form={form} documents={documents} set={set} />}

          {error && <div className="mt-4 rounded-xl bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 px-4 py-3 text-sm">{error}</div>}
          {(submitting || uploading) && (
            <div className="mt-4 text-sm text-slate-500">{uploading ? "Uploading documents..." : "Submitting application..."}</div>
          )}

          <div className="mt-6 flex justify-between">
            <button
              type="button"
              disabled={step === 0 || submitting}
              onClick={() => { setError(""); setFieldErrors({}); setStep(s => Math.max(0, s - 1)); }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </button>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  if (!validateCurrent()) return;
                  setStep(s => s + 1);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || uploading}
                onClick={submit}
                className="rounded-xl bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                {submitting ? "Submitting..." : uploading ? "Uploading..." : "Submit application"}
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
