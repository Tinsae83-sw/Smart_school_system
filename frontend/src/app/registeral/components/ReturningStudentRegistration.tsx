"use client";

import { useEffect, useState } from "react";
import { admissionsApi, fetchAuthenticatedFile } from "@/lib/api";
import { toast } from "@/components/Toast";
import { useRegistrarTranslation } from "@/translations/registrar";

type Eligibility = {
  complete: boolean;
  passed: boolean;
  eligible_for_promotion: boolean;
  overall_average: number | null;
  missing_grades: Array<{ subject: string; semester: number; status: string }>;
  failed_subjects: Array<{ subject: string; mark: number }>;
  disciplinary_holds: Array<{ reason: string }>;
  attendance: {
    total_records: number;
    present_records: number;
    attendance_rate: number | null;
    is_eligibility_blocker: false;
  };
  pending_payment_warnings: Array<{ status: string }>;
};

type ReturningDocument = {
  document_id: number;
  document_type: string;
  file_name: string;
  mime_type: string;
  verification_status: string;
  created_at: string;
};

type ReturningLookup = {
  student_id: number;
  student_number: string;
  full_name: string;
  grade_level: number;
  class_name: string;
  academic_year: string;
  stream?: string | null;
  guardians: Array<{ full_name: string; relationship?: string; is_primary_contact: boolean }>;
  documents: ReturningDocument[];
  eligibility: Eligibility;
};

type DocumentPreview = {
  url: string;
  mimeType: string;
  fileName: string;
};

export default function ReturningStudentRegistration() {
  const tr = useRegistrarTranslation();
  const [studentNumber, setStudentNumber] = useState("");
  const [student, setStudent] = useState<ReturningLookup | null>(null);
  const [requestType, setRequestType] = useState<"PROMOTION" | "REPEAT">("PROMOTION");
  const [targetStream, setTargetStream] = useState("");
  const [loading, setLoading] = useState(false);
  const [previewLoadingId, setPreviewLoadingId] = useState<number | null>(null);
  const [preview, setPreview] = useState<DocumentPreview | null>(null);
  const [previewError, setPreviewError] = useState("");

  useEffect(() => () => {
    if (preview?.url) window.URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function lookup() {
    setLoading(true);
    setStudent(null);
    setPreview(null);
    setPreviewError("");
    try {
      const response = await admissionsApi.get(
        `/students/lookup?student_number=${encodeURIComponent(studentNumber.trim())}`,
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(tr(body?.error || "Student not found."));
      const foundStudent = body.data as ReturningLookup;
      setStudent(foundStudent);
      setRequestType(foundStudent.grade_level === 12 ? "REPEAT" : "PROMOTION");
      setTargetStream("");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? tr(error.message) : tr("Unable to load student."));
    } finally {
      setLoading(false);
    }
  }

  async function previewDocument(document: ReturningDocument) {
    setPreviewLoadingId(document.document_id);
    setPreview(null);
    setPreviewError("");
    try {
      const blob = await fetchAuthenticatedFile(admissionsApi.downloadUrl(document.document_id));
      setPreview({
        url: window.URL.createObjectURL(blob),
        mimeType: blob.type || document.mime_type,
        fileName: document.file_name,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? tr(error.message) : tr("Unable to preview document.");
      setPreviewError(message);
    } finally {
      setPreviewLoadingId(null);
    }
  }

  async function submitRequest() {
    if (!student || !canSubmit) return;
    setLoading(true);
    try {
      const response = await admissionsApi.post("/returning-requests", {
        student_id: student.student_id,
        request_type: requestType,
        target_stream: student.grade_level === 10 && requestType === "PROMOTION"
          ? targetStream
          : undefined,
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(tr(body?.error || "Unable to submit request."));
      toast.success(tr("Returning-student request submitted for Principal approval."));
      setStudent(null);
      setStudentNumber("");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? tr(error.message) : tr("Unable to submit request."));
    } finally {
      setLoading(false);
    }
  }

  const eligibility = student?.eligibility;
  const canSubmit = Boolean(eligibility?.complete && (
    requestType === "PROMOTION"
      ? eligibility.eligible_for_promotion
      : !eligibility.passed
  ) && !(student?.grade_level === 10 && requestType === "PROMOTION" && !targetStream));
  const eligibilityStatus = !eligibility?.complete
    ? tr("Grades incomplete")
    : eligibility.eligible_for_promotion
      ? tr("Eligible for promotion")
      : eligibility.passed
        ? tr("Promotion blocked by disciplinary hold")
        : tr("Repeat eligibility criteria met");

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tr("Returning Student")}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {tr("Load existing student information and documents. Submit a promotion or repeat request for Principal review.")}
        </p>
        <div className="mt-4 flex gap-3">
          <input
            value={studentNumber}
            onChange={(event) => setStudentNumber(event.target.value)}
            placeholder={tr("Student ID")}
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
          />
          <button type="button" disabled={loading || !studentNumber.trim()} onClick={lookup}
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {loading ? tr("Loading...") : tr("Load student")}
          </button>
        </div>
      </div>

      {student && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
          <div className="grid gap-4 md:grid-cols-2">
            <div><span className="text-xs text-slate-500">{tr("Student")}</span><p className="font-semibold">{student.full_name}</p></div>
            <div><span className="text-xs text-slate-500">{tr("Student ID")}</span><p className="font-semibold">{student.student_number}</p></div>
            <div><span className="text-xs text-slate-500">{tr("Current class")}</span><p className="font-semibold">{student.class_name} / {tr("Grade")} {student.grade_level}</p></div>
            <div><span className="text-xs text-slate-500">{tr("Academic year")}</span><p className="font-semibold">{student.academic_year}</p></div>
            {student.stream && <div><span className="text-xs text-slate-500">{tr("Current stream")}</span><p className="font-semibold">{tr(student.stream === "NATURAL_SCIENCE" ? "Natural Science" : "Social Science")}</p></div>}
          </div>

          <section className="mt-5 rounded-xl bg-slate-50 p-4 dark:bg-slate-900/50">
            <h3 className="font-semibold">{tr("Eligibility review")}</h3>
            <p className="mt-2 text-sm font-semibold">{tr("Eligibility status")}: {eligibilityStatus}</p>
            <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
              <p>{tr("Overall average")}: <strong>{eligibility?.overall_average ?? "—"}%</strong></p>
              <p>{tr("Missing grades")}: <strong>{eligibility?.missing_grades.length ?? 0}</strong></p>
              <p>{tr("Failed subjects")}: <strong>{eligibility?.failed_subjects.length ?? 0}</strong></p>
              <p>{tr("Disciplinary holds")}: <strong>{eligibility?.disciplinary_holds.length ?? 0}</strong></p>
              <p>{tr("Attendance")}: <strong>{eligibility?.attendance.attendance_rate === null
                ? tr("No attendance records")
                : `${eligibility?.attendance.attendance_rate}%`}</strong></p>
              <p>{tr("Pending fee items (informational)")}: <strong>{eligibility?.pending_payment_warnings.length ?? 0}</strong></p>
            </div>
            {eligibility?.failed_subjects.map((item) => (
              <p key={item.subject} className="mt-2 text-sm text-rose-700 dark:text-rose-300">
                {item.subject}: {item.mark}%
              </p>
            ))}
            {eligibility?.disciplinary_holds.length ? (
              <p className="mt-2 text-sm text-amber-800 dark:text-amber-200">
                {tr("An active or pending disciplinary hold blocks promotion only; it does not block an otherwise eligible repeat.")}
              </p>
            ) : null}
          </section>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold">
              {tr("Request")}
              <select value={requestType} onChange={(event) => setRequestType(event.target.value as "PROMOTION" | "REPEAT")}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900">
                {student.grade_level < 12 && <option value="PROMOTION" disabled={!eligibility?.eligible_for_promotion}>{tr("Promote to next grade")}</option>}
                <option value="REPEAT" disabled={!eligibility?.complete || Boolean(eligibility?.passed)}>{tr("Repeat current grade")}</option>
              </select>
            </label>
            {student.grade_level === 10 && requestType === "PROMOTION" && (
              <label className="text-sm font-semibold">
                {tr("Grade 11 stream")}
                <select value={targetStream} onChange={(event) => setTargetStream(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900">
                  <option value="">{tr("Select stream")}</option>
                  <option value="NATURAL_SCIENCE">{tr("Natural Science")}</option>
                  <option value="SOCIAL_SCIENCE">{tr("Social Science")}</option>
                </select>
              </label>
            )}
          </div>

          <div className="mt-5">
            <p className="text-sm font-semibold">{tr("Guardians")}</p>
            <p className="mt-1 text-sm text-slate-500">
              {student.guardians.map((guardian) => guardian.full_name).join(", ") || tr("No linked guardians")}
            </p>
            <h3 className="mt-4 text-sm font-semibold">{tr("Stored documents")}</h3>
            {student.documents.length ? (
              <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">
                {student.documents.map((document) => (
                  <li key={document.document_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <div>
                      <p className="font-medium">{tr(document.document_type.replace(/_/g, " "))} · {document.file_name}</p>
                      <p className="text-xs text-slate-500">{tr(document.verification_status.replace(/_/g, " "))} · {new Date(document.created_at).toLocaleDateString()}</p>
                    </div>
                    <button type="button" disabled={previewLoadingId === document.document_id}
                      onClick={() => void previewDocument(document)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-600">
                      {previewLoadingId === document.document_id ? tr("Loading...") : tr("Preview")}
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-slate-500">{tr("No documents uploaded yet.")}</p>}
            {previewError && <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">{previewError}</p>}
            {preview && (
              <div className="mt-4 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{preview.fileName}</p>
                  <button type="button" onClick={() => setPreview(null)} className="text-sm underline">{tr("Close preview")}</button>
                </div>
                {preview.mimeType.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview.url} alt={preview.fileName} className="max-h-[36rem] max-w-full object-contain" />
                ) : (
                  <iframe src={preview.url} title={preview.fileName} className="h-[36rem] w-full rounded-lg" />
                )}
              </div>
            )}
          </div>

          <button type="button" disabled={loading || !canSubmit} onClick={submitRequest}
            className="mt-5 rounded-xl bg-navy-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {tr("Submit to Principal")}
          </button>
        </div>
      )}
    </section>
  );
}
