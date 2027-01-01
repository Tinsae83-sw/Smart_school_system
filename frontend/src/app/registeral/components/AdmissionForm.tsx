"use client";

import { useCallback, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { admissionsApi } from "@/lib/api";
import { normalizePhone } from "@/lib/validation";
import { cardClass } from "./shared";
import {
  AcademicStep, ContactStep, DocumentsStep, FormState, GuardianStep,
  PersonalStep, ReviewStep, validatePhotoFile, validateStepFields,
} from "./steps";
import { StagedDocument } from "./DocumentUploadCard";
import { useRegistrarTranslation } from "@/translations/registrar";

const STEPS = ["Personal", "Academic", "Guardian", "Contact", "Documents", "Review"];

const initialDocuments = (): StagedDocument[] => [
  { key: "birth", documentType: "BIRTH_CERTIFICATE", label: "Birth Certificate", required: true, file: null },
  { key: "prev", documentType: "PREVIOUS_CERTIFICATE", label: "Previous Academic Certificate / Report Card", required: false, file: null },
  { key: "transcript", documentType: "TRANSCRIPT", label: "Last Year's Transcript", required: true, file: null },
  { key: "transfer", documentType: "TRANSFER_CERTIFICATE", label: "Transfer Certificate", required: false, file: null },
  { key: "other", documentType: "OTHER", label: "Additional Supporting Document", required: false, file: null },
];

function initialForm(): FormState {
  return {
    first_name: "", middle_name: "", last_name: "",
    gender: "", date_of_birth: "", place_of_birth: "",
    student_phone: "", student_email: "",
    current_class_id: "", admission_type: "NEW_ADMISSION",
    grade_level: "", stream: "",
    previous_school_name: "", previous_grade: "", previous_academic_year: "", transfer_date: "",
    home_address: "",
    emergency_contact_first_name: "", emergency_contact_middle_name: "",
    emergency_contact_last_name: "", emergency_contact_phone: "",
    photo: null,
    guardians: [{ first_name: "", middle_name: "", last_name: "", relationship: "Father", email: "", phone_number: "" }],
    declaration: false,
  };
}

export default function AdmissionForm() {
  const tr = useRegistrarTranslation();
  const [form, setFormState] = useState<FormState>(initialForm);
  const [documents, setDocuments] = useState<StagedDocument[]>(initialDocuments);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [resendingCredentials, setResendingCredentials] = useState(false);
  const [result, setResult] = useState<{
    id: number;
    number: string;
    uploaded: number;
    failed: number;
    photoOk: boolean | null;
    credentialDelivery?: Array<{ role: string; email: string; status: string; reason?: string }>;
  } | null>(null);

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
  const validateFieldOnBlur = useCallback((field: string) => {
    const stepErrors = validateStepFields(step, form);
    setFieldErrors(prev => {
      const next = { ...prev };
      if (stepErrors[field]) next[field] = stepErrors[field];
      else delete next[field];
      return next;
    });
  }, [form, step]);

  const setDocument = useCallback((doc: StagedDocument) => {
    setDocuments(ds => ds.map(d => (d.key === doc.key ? doc : d)));
  }, []);

  /** Non-field (banner-level) checks for the current step. */
  function validateStep(): string {
    if (step === 0) {
      if (!form.photo) return "A student photo (JPG or PNG) is required to submit the application.";
      const photoErr = validatePhotoFile(form.photo);
      if (photoErr) return photoErr;
    }
    if (step === 2) {
      if (!form.no_guardian_available && form.guardians.every(g => !g.email && !g.phone_number))
        return "At least one guardian needs an email or phone number so their account can be created.";
    }
    if (step === 4) {
      const birth = documents.find(d => d.documentType === "BIRTH_CERTIFICATE");
      const transcript = documents.find(d => d.documentType === "TRANSCRIPT");
      if (form.admission_type === "TRANSFER") {
        const transfer = documents.find(d => d.documentType === "TRANSFER_CERTIFICATE");
        const prev = documents.find(d => d.documentType === "PREVIOUS_CERTIFICATE");
        if (!transfer?.file) return "Transfer students must upload a Transfer Certificate.";
        if (!prev?.file) return "Transfer students must upload a Previous Academic Certificate.";
      }
      if (!birth?.file) return "The Birth Certificate is required.";
      if (!transcript?.file) return "Last year's Transcript is required.";
      for (const d of documents) {
        if (d.file && !["pdf", "jpg", "jpeg", "png"].includes(d.file.name.split(".").pop()?.toLowerCase() || ""))
          return `${d.label}: only PDF, JPG, JPEG, PNG allowed.`;
        if (d.file && d.file.size >= 15 * 1024 * 1024) return `${d.label}: file must be smaller than 15 MB.`;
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
          student_phone: normalizePhone(form.student_phone) || undefined,
          student_email: form.student_email.trim().toLowerCase() || undefined,
          home_address: form.home_address || undefined,
          emergency_contact_first_name: form.emergency_contact_first_name,
          emergency_contact_middle_name: form.emergency_contact_middle_name,
          emergency_contact_last_name: form.emergency_contact_last_name,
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
        guardians: form.no_guardian_available
          ? []
          : form.guardians.map(g => ({
              first_name: g.first_name,
              middle_name: g.middle_name,
              last_name: g.last_name,
              relationship: g.relationship,
              email: g.email.trim().toLowerCase() || undefined,
              phone_number: normalizePhone(g.phone_number) || undefined,
            })),
        no_guardian_available: Boolean(form.no_guardian_available),
        ...(form.no_guardian_available ? {
          guardian_exception_reason: form.guardian_exception_reason || undefined,
          guardian_exception_note: form.guardian_exception_note || undefined,
        } : {}),
        declaration_accepted: form.declaration,
      };

      const res = await admissionsApi.post("/applications", payload);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const details = Array.isArray(data?.details) ? data.details.filter((detail: unknown): detail is string => typeof detail === "string") : [];
        const emergencyFieldLabels: Record<string, string> = {
          "Emergency contact first name": "emergency_contact_first_name",
          "Emergency contact middle name": "emergency_contact_middle_name",
          "Emergency contact last name": "emergency_contact_last_name",
        };
        const mappedFieldErrors: Record<string, string> = {};
        const remainingDetails: string[] = [];
        for (const detail of details) {
          const matchingLabel = Object.keys(emergencyFieldLabels).find((label) => detail.startsWith(`${label}:`));
          if (!matchingLabel) {
            remainingDetails.push(detail);
            continue;
          }
          const message = /required/i.test(detail)
            ? "Emergency contact name is required."
            : /at least|at most|characters/i.test(detail)
              ? "Emergency contact name must be 2 to 50 characters."
              : "Emergency contact name may use only Latin or Ethiopic letters, spaces, apostrophes, or hyphens.";
          mappedFieldErrors[emergencyFieldLabels[matchingLabel]] = message;
        }
        if (data?.error === "Student full name must be different from every guardian full name.") {
          mappedFieldErrors.guardian_0_first_name = "Student full name must differ from every guardian full name.";
        }
        if (Object.keys(mappedFieldErrors).length > 0) {
          setFieldErrors((previous) => ({ ...previous, ...mappedFieldErrors }));
        }
        setError(data?.error === "Validation failed" && Object.keys(mappedFieldErrors).length > 0
          ? remainingDetails.length ? remainingDetails.join("; ") : "Please correct the highlighted fields."
          : data?.error || "Submission failed.");
        return;
      }

      const applicationId = data.data.application_id;
      const applicationNumber = data.data.application_number;
      const previousAcademicYear = data.data.previous_academic_year;

      // Upload staged documents
      setUploading(true);
      let uploaded = 0;
      let failed = 0;
      for (const doc of documents) {
        if (!doc.file) continue;
        const fd = new FormData();
        fd.append("file", doc.file);
        fd.append("document_type", doc.documentType);
        if (doc.documentType === "TRANSCRIPT" && previousAcademicYear) {
          fd.append("academic_year", previousAcademicYear);
        }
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

      if (failed === 0) {
        const submit = await admissionsApi.patch(`/applications/${applicationId}/submit`, {});
        const submitData = await submit.json().catch(() => null);
        if (!submit.ok) {
          setError(submitData?.error || "The draft could not be submitted.");
          setUploading(false);
          return;
        }
        setResult({
          id: applicationId,
          number: applicationNumber,
          uploaded,
          failed,
          photoOk,
          credentialDelivery: submitData?.data?.credentialDelivery || [],
        });
      } else {
        setError("One or more documents failed to upload. Retry uploads from the application detail; the draft remains incomplete.");
        setUploading(false);
        return;
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
      setUploading(false);
    }
  }

  async function resendCredentials() {
    if (!result) return;
    setResendingCredentials(true);
    setError("");
    try {
      const response = await admissionsApi.post(`/applications/${result.id}/resend-credentials`, { recipient: "ALL" });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error || "Unable to resend credentials.");
        return;
      }
      setResult({
        ...result,
        credentialDelivery: data?.data?.credentialDelivery || [],
      });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setResendingCredentials(false);
    }
  }

  if (result) {
    return (
      <main className="min-h-screen bg-slate-100 dark:bg-slate-900 flex items-center justify-center px-6 py-12">
        <div className={`${cardClass} max-w-lg w-full p-8 text-center`}>
          <CheckCircle2 className="h-14 w-14 text-emerald-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{tr("Application submitted")}</h1>
          <p className="mt-2 text-slate-500 dark:text-slate-400">
            {tr("Application")} <strong className="font-mono">{result.number}</strong> {tr("is pending review.")}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {result.uploaded} {tr("document(s) uploaded")}{result.failed > 0 ? `, ${result.failed} ${tr("failed — re-upload from the admin panel")}` : ""}.
          </p>
          {result.photoOk === false && (
          <p className="mt-1 text-sm text-amber-600">{tr("Student photo failed to upload — re-upload it from the application detail.")}</p>
          )}
          {result.credentialDelivery && result.credentialDelivery.some(d => d.status === "FAILED") && (
            <div role="alert" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-left text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
              <p className="font-semibold">{tr("Some credential emails could not be sent.")}</p>
              {result.credentialDelivery.filter(d => d.status === "FAILED").map((d, index) => (
                <p key={index}>{tr(d.role)}: {d.email || tr("email unavailable")} — {tr(d.reason || "Delivery failed")}</p>
              ))}
            </div>
          )}
          {result.credentialDelivery && (
            <button
              type="button"
              onClick={resendCredentials}
              disabled={resendingCredentials}
              className="mt-3 rounded-xl border border-teal-300 px-4 py-2 text-sm font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50 dark:border-teal-700 dark:text-teal-300"
            >
              {tr(resendingCredentials ? "Resending..." : "Resend credentials")}
            </button>
          )}
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            {tr("A SENT email status means the mail server accepted the message; it does not confirm inbox delivery. If login details do not arrive, report it below.")}
          </p>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            <Link href="/report-missing-credentials" className="font-medium text-teal-700 hover:underline dark:text-teal-300">
              Didn&apos;t receive your login details? / የመግቢያ መረጃዎን አላገኙም?
            </Link>
          </p>
          {error && <div role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-400">{tr(error)}</div>}
          <div className="mt-6 flex flex-col gap-3">
            <button
              onClick={() => { setFormState(initialForm()); setDocuments(initialDocuments()); setResult(null); setStep(0); }}
              className="rounded-2xl border border-slate-300 dark:border-slate-600 px-5 py-3 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              {tr("Register another student")}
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
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{tr("Student Admission Registration")}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{tr("Step")} {step + 1} {tr("of")} {STEPS.length}: {tr(STEPS[step])}</p>
        </div>

        <div className="flex gap-2 mb-6">
          {STEPS.map((s, i) => (
            <div key={s} className={`h-2 flex-1 rounded-full ${i <= step ? "bg-teal-500" : "bg-slate-200 dark:bg-slate-700"}`} />
          ))}
        </div>

        <div className={`${cardClass} p-6`}>
          {step === 0 && <PersonalStep form={form} set={set} errors={fieldErrors} onBlurField={validateFieldOnBlur} />}
          {step === 1 && <AcademicStep form={form} set={set} errors={fieldErrors} onBlurField={validateFieldOnBlur} />}
          {step === 2 && <GuardianStep form={form} set={set} errors={fieldErrors} onBlurField={validateFieldOnBlur} />}
          {step === 3 && <ContactStep form={form} set={set} errors={fieldErrors} onBlurField={validateFieldOnBlur} />}
          {step === 4 && <DocumentsStep documents={documents} setDocument={setDocument} />}
          {step === 5 && <ReviewStep form={form} documents={documents} set={set} />}

          {error && <div className="mt-4 rounded-xl bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 px-4 py-3 text-sm">{tr(error)}</div>}
          {(submitting || uploading) && (
            <div className="mt-4 text-sm text-slate-500">{tr(uploading ? "Uploading documents..." : "Submitting application...")}</div>
          )}

          <div className="mt-6 flex justify-between">
            <button
              type="button"
              disabled={step === 0 || submitting}
              onClick={() => { setError(""); setFieldErrors({}); setStep(s => Math.max(0, s - 1)); }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> {tr("Previous")}
            </button>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  if (!validateCurrent()) return;
                  setStep(s => s + 1);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
              >
                {tr("Next")} <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || uploading}
                onClick={submit}
                className="rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {tr(submitting ? "Submitting..." : uploading ? "Uploading..." : "Submit application")}
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
