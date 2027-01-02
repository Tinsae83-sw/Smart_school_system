"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2, Download, FileText, IdCard, Info, Plus, Search, ShieldCheck, Upload, X, XCircle,
} from "lucide-react";
import { admissionsApi } from "@/lib/api";
import { getAuthenticatedRole, getToken } from "@/lib/auth";
import { cardClass, inputClass, readError } from "../components/shared";
import { StudentIdCard, printIdCard, IdCardStudent } from "../components/StudentIdCard";
import { useLanguage } from "@/contexts/LanguageContext";
import { useRegistrarTranslation } from "@/translations/registrar";
import CredentialDeliveryPanel, { type DeliverySummary } from "@/components/CredentialDeliveryPanel";

type AdmissionDeliveryAccount = DeliverySummary & {
  user_id: number;
  full_name: string;
  email: string;
  role: string;
  must_change_password: boolean;
};

type MissingCredentialsReport = {
  report_id: number;
  recipient_role: string;
  expected_email: string;
  reported_at: string;
};

function AdmissionCredentialDeliverySection({
  applicationId,
  status,
  noGuardianAvailable,
  focusReportId,
}: {
  applicationId: number;
  status: string;
  noGuardianAvailable: boolean;
  focusReportId: number | null;
}) {
  const tr = useRegistrarTranslation();
  const { language } = useLanguage();
  const [accounts, setAccounts] = useState<AdmissionDeliveryAccount[]>([]);
  const [reports, setReports] = useState<MissingCredentialsReport[]>([]);
  const [open, setOpen] = useState(noGuardianAvailable || status === "ACTIVE" || focusReportId !== null);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsError, setAccountsError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    setAccountsLoading(true);
    setAccountsError("");
    admissionsApi
      .get(`/applications/${applicationId}/credential-deliveries`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Unable to load delivery history.");
        if (active) {
          setAccounts(json?.data?.accounts || []);
          setReports(json?.data?.reports || []);
        }
      })
      .catch((err) => {
        if (active) setAccountsError(err instanceof Error ? err.message : "Unable to load delivery history.");
      })
      .finally(() => {
        if (active) setAccountsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, applicationId]);

  useEffect(() => {
    if (!open || !focusReportId || accountsLoading) return;
    document.getElementById(`missing-credentials-report-${focusReportId}`)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [open, focusReportId, reports, accountsLoading]);

  return (
    <section className="mb-4 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300"
      >
        {tr(open ? "Hide credential delivery history" : "Show credential delivery history")}
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          {accountsError && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{accountsError}</p>}
          {reports.map((report) => (
            <div
              id={`missing-credentials-report-${report.report_id}`}
              key={report.report_id}
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
            >
              <strong>{language === "am" ? "ራሱ ሪፖርት አድርጓል፦ አልደረሰም" : "Self-reported: not received"}</strong>
              <span className="ml-2">{tr(report.recipient_role)} · {report.expected_email} · </span>
              <time dateTime={report.reported_at}>
                {new Date(report.reported_at).toLocaleString(language === "am" ? "am-ET" : "en-US")}
              </time>
            </div>
          ))}
          {accounts.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {accountsLoading ? tr("Loading...") : accountsError ? "" : tr("No linked accounts found.")}
            </p>
          ) : (
            accounts.map((acc) => (
              <CredentialDeliveryPanel
                key={acc.user_id}
                title={`${acc.role}: ${acc.full_name} (${acc.email})`}
                mustChangePassword={acc.must_change_password}
                isStudentAccount={acc.role === "STUDENT"}
                noGuardianAvailable={noGuardianAvailable && acc.role === "STUDENT"}
                loadSummary={async () => {
                  const res = await admissionsApi.get(`/applications/${applicationId}/credential-deliveries`);
                  const json = await res.json();
                  if (!res.ok) throw new Error(json?.error || "Unable to load delivery history.");
                  const found = (json?.data?.accounts || []).find(
                    (item: AdmissionDeliveryAccount) => item.user_id === acc.user_id
                  );
                  return (found || acc) as DeliverySummary;
                }}
                onResend={["INCOMPLETE", "PENDING_APPROVAL"].includes(status) ? async () => {
                    const res = await admissionsApi.post(`/applications/${applicationId}/resend-credentials`, {
                      recipient: acc.role === "STUDENT" ? "STUDENT" : "PARENT",
                    });
                    const json = await res.json();
                    if (!res.ok) throw new Error(json?.error || "Resend failed.");
                    return { message: json?.message };
                  } : undefined}
                onActiveStudentRecovery={status === "ACTIVE" && acc.role === "STUDENT" && acc.must_change_password ? async (confirmation) => {
                  const res = await admissionsApi.post(
                    `/applications/${applicationId}/users/${acc.user_id}/resend-credentials`,
                    confirmation
                  );
                  const json = await res.json();
                  if (!res.ok) throw new Error(json?.error || "Credential recovery failed.");
                  return { message: json?.message || json?.data?.message };
                } : undefined}
                recoveryRequiresConfirmation={!noGuardianAvailable}
                onResendApproval={status === "ACTIVE" ? async () => {
                  const res = await admissionsApi.post(
                    `/applications/${applicationId}/users/${acc.user_id}/resend-approval-email`,
                    {}
                  );
                  const json = await res.json();
                  if (!res.ok) throw new Error(json?.error || "Approval email resend failed.");
                  return { message: json?.message };
                } : undefined}
                onViewPassword={async () => {
                  const res = await admissionsApi.post(
                    `/applications/${applicationId}/users/${acc.user_id}/view-temporary-password`,
                    { confirmed: true }
                  );
                  const json = await res.json();
                  if (!res.ok) throw new Error(json?.error || "Unable to view temporary password.");
                  return json?.data;
                }}
              />
            ))
          )}
        </div>
      )}
    </section>
  );
}

type ApplicationRow = {
  application_id: number;
  application_number: string;
  status: string;
  admission_type: string;
  submitted_at: string;
  student: {
    student_id: number;
    student_number: string | null;
    full_name: string;
    email: string;
    class_name?: string;
    academic_year?: string;
  } | null;
  primary_parent: { full_name: string; email: string; phone_number?: string } | null;
  document_count: number;
};

type DocumentRecord = {
  document_id: number;
  document_type: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  verification_status: string;
  verification_comment?: string | null;
  created_at: string;
};

type ApplicationDetail = {
  application_id: number;
  application_number: string;
  status: string;
  admission_type: string;
  rejection_reason?: string | null;
  no_guardian_available?: boolean;
  guardian_exception_reason?: string | null;
  guardian_exception_note?: string | null;
  guardian_exception_approved?: boolean | null;
  submitted_at: string;
  student: {
    student_id: number;
    student_number: string | null;
    gender?: string;
    date_of_birth?: string;
    home_address?: string;
    emergency_contact_name?: string;
    emergency_contact_first_name?: string;
    emergency_contact_middle_name?: string;
    emergency_contact_last_name?: string;
    emergency_contact_phone?: string;
    student_phone?: string;
    student_email?: string;
    photo_url?: string | null;
    user: { full_name: string; email: string; is_active: boolean };
    current_class?: { class_name: string; academic_year: string } | null;
    student_parents: {
      relationship?: string;
      is_primary_contact: boolean;
      parent: { user: { full_name: string; email: string; phone_number?: string } };
    }[];
    academic_records: { record_id: number; school_name: string; grade: string; academic_year: string }[];
  };
  documents: DocumentRecord[];
  timeline?: Array<{
    log_id: number;
    action: string;
    at: string;
    actor: { full_name: string; role: string } | null;
    details: Record<string, unknown> | null;
  }>;
  existing_number_issued_too_early?: boolean;
};

const STATUS_STYLES: Record<string, string> = {
  PENDING_APPROVAL: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  ACTIVE: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  REJECTED: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  INCOMPLETE: "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
};

const DOC_STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700",
  VERIFIED: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-rose-50 text-rose-700",
  CORRECTION_REQUIRED: "bg-teal-50 text-teal-700",
};

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  BIRTH_CERTIFICATE: "Birth Certificate",
  PREVIOUS_CERTIFICATE: "Previous Certificate",
  TRANSCRIPT: "Transcript",
  TRANSFER_CERTIFICATE: "Transfer Certificate",
  OTHER: "Other Document",
};

const ADMISSION_TYPE_LABELS: Record<string, string> = {
  NEW_ADMISSION: "New Admission",
  TRANSFER: "Transfer",
  RETURNING: "Returning",
};

function ageFromDob(dob?: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age >= 0 ? age : null;
}

function idValidUntil(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d.getFullYear()}/${months[d.getMonth()]}/${String(d.getDate()).padStart(2, "0")}`;
}

export default function ApplicationsPage() {
  const { language } = useLanguage();
  const tr = useRegistrarTranslation();
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [docComment, setDocComment] = useState<Record<number, string>>({});
  const [uploading, setUploading] = useState(false);
  const [canApprove, setCanApprove] = useState(false);
  const [canVerifyDocuments, setCanVerifyDocuments] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    action: "approve" | "reject" | "request-information";
    reason: string;
    approveGuardianException?: boolean;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [idCardOpen, setIdCardOpen] = useState(false);
  const [credentialBusy, setCredentialBusy] = useState(false);
  const [credentialMessage, setCredentialMessage] = useState("");
  const [focusReportId, setFocusReportId] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState("");
  const openedQueryApplication = useRef<string | null>(null);

  useEffect(() => {
    const role = getAuthenticatedRole();
    setCanApprove(role === "PRINCIPAL");
    setCanVerifyDocuments(role === "PRINCIPAL");
  }, []);

  const authHeaders = useCallback((): Record<string, string> => {
    const role = getAuthenticatedRole();
    const token = role ? getToken(role) : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (typeFilter) params.set("admission_type", typeFilter);
      if (search) params.set("search", search);
      const res = await admissionsApi.get(`/applications?${params.toString()}`);
      if (!res.ok) {
        setError(await readError(res, "Failed to load applications."));
        return;
      }
      const payload = await res.json();
      setApplications(payload.data || []);
    } catch {
      setError("Failed to load applications.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, search]);

  useEffect(() => { loadApplications(); }, [loadApplications]);

  const openDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await admissionsApi.get(`/applications/${id}`);
      if (res.ok) setDetail((await res.json()).data);
      else setError(await readError(res, "Failed to load application."));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const applicationId = params.get("application");
    const reportId = Number(params.get("report"));
    setFocusReportId(Number.isSafeInteger(reportId) && reportId > 0 ? reportId : null);
    if (!applicationId || openedQueryApplication.current === applicationId) return;
    const parsedApplicationId = Number(applicationId);
    if (!Number.isSafeInteger(parsedApplicationId) || parsedApplicationId <= 0) return;
    openedQueryApplication.current = applicationId;
    void openDetail(parsedApplicationId);
  }, [openDetail]);

  async function refreshDetail(id: number) {
    const res = await admissionsApi.get(`/applications/${id}`);
    if (res.ok) setDetail((await res.json()).data);
  }

  async function docAction(documentId: number, action: "verify" | "reject" | "request-correction") {
    setBusyId(documentId);
    try {
      const res = await admissionsApi.patch(`/documents/${documentId}/${action}`, {
        comment: docComment[documentId] || undefined,
      });
      if (!res.ok) {
        setError(await readError(res, "Document update failed."));
        return;
      }

      if (detail) await refreshDetail(detail.application_id);
    } finally {
      setBusyId(null);
    }
  }

  async function previewDocument(doc: DocumentRecord) {
    try {
      const response = await fetch(admissionsApi.downloadUrl(doc.document_id), { headers: authHeaders() });
      if (!response.ok) throw new Error(await response.text());
      const blob = await response.blob();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewName(doc.file_name);
      setPreviewUrl(URL.createObjectURL(blob));
    } catch {
      setError("Unable to preview document.");
    }
  }

  function applicationAction(action: "approve" | "reject" | "request-information") {
    if (!detail) return;
    setPendingAction({ action, reason: "", approveGuardianException: false });
  }

  async function submitApplicationAction() {
    if (!detail || !pendingAction || actionBusy) return;
    const { action, reason, approveGuardianException } = pendingAction;
    const trimmedReason = reason.trim();
    if (action !== "approve" && !trimmedReason) {
      setError(action === "reject" ? "A rejection reason is required." : "Please describe the information needed.");
      return;
    }
    if (action === "approve" && detail.no_guardian_available && !approveGuardianException) {
      setError("You must explicitly approve the no-guardian exception before approving this admission.");
      return;
    }

    setActionBusy(true);
    setBusyId(-1);
    try {
      const res = await admissionsApi.patch(`/applications/${detail.application_id}/${action}`, {
        reason: trimmedReason || undefined,
        ...(action === "approve" && detail.no_guardian_available
          ? { approve_guardian_exception: Boolean(approveGuardianException) }
          : {}),
      });
      if (!res.ok) {
        setError(await readError(res, "Action failed."));
        return;
      }
      setPendingAction(null);
      await refreshDetail(detail.application_id);
      loadApplications();
    } finally {
      setActionBusy(false);
      setBusyId(null);
    }
  }

  async function handleDocUpload(applicationId: number, file: File, documentType: string) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("document_type", documentType);
      const res = await admissionsApi.upload(`/applications/${applicationId}/documents`, fd);
      if (!res.ok) {
        setError(await readError(res, "Upload failed."));
        return;
      }
      await refreshDetail(applicationId);
    } finally {
      setUploading(false);
    }
  }

  async function resendCredentials() {
    if (!detail) return;
    setCredentialBusy(true);
    setCredentialMessage("");
    try {
      const res = await admissionsApi.post(`/applications/${detail.application_id}/resend-credentials`, { recipient: "ALL" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setCredentialMessage(data?.error || "Unable to resend credentials.");
        return;
      }
      const failed = data?.data?.credentialDelivery?.filter((d: { status: string }) => d.status === "FAILED") || [];
      setCredentialMessage(failed.length
        ? `Some credential emails failed: ${failed.map((d: { role: string; email: string }) => `${d.role} (${d.email})`).join(", ")}`
        : "Credentials resent successfully.");
    } finally {
      setCredentialBusy(false);
    }
  }

  function buildIdCardStudent(d: ApplicationDetail): IdCardStudent | null {
    if (!d.student || !d.student.student_number) return null;
    const primary =
      d.student.student_parents.find(sp => sp.is_primary_contact) || d.student.student_parents[0];
    return {
      student_id: d.student.student_id,
      student_number: d.student.student_number,
      name: d.student.user.full_name,
      gender: d.student.gender ?? null,
      age: ageFromDob(d.student.date_of_birth),
      dateOfBirth: d.student.date_of_birth ?? null,
      phone: d.student.student_phone || primary?.parent.user.phone_number || null,
      address: d.student.home_address || null,
      validUntil: idValidUntil(),
      photoUrl: d.student.photo_url || null,
      emergencyContactName: d.student.emergency_contact_first_name &&
        d.student.emergency_contact_middle_name &&
        d.student.emergency_contact_last_name
        ? [
            d.student.emergency_contact_first_name,
            d.student.emergency_contact_middle_name,
            d.student.emergency_contact_last_name,
          ].join(" ")
        : d.student.emergency_contact_name || null,
      emergencyContactPhone: d.student.emergency_contact_phone || null,
    };
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{tr("Admission Applications")}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {tr(canVerifyDocuments
              ? "Review registrations, verify documents, and approve admissions."
              : "Review registrations and manage applications.")}
          </p>
        </div>
        <Link
          href="/registeral/register"
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-4 w-4" /> {tr("New Application")}
        </Link>
      </div>

      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === "Enter" && loadApplications()}
            placeholder={tr("Search name, application #, email...")}
            className={`${inputClass} !mt-0 pl-9`}
          />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm">
          <option value="">{tr("All statuses")}</option>
          {["PENDING_APPROVAL", "INCOMPLETE", "ACTIVE", "REJECTED", "SUSPENDED"].map(s => <option key={s} value={s}>{tr(s.replace(/_/g, " "))}</option>)}
        </select>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm">
          <option value="">{tr("All admission types")}</option>
          {Object.entries(ADMISSION_TYPE_LABELS).filter(([v]) => v !== "RETURNING").map(([v, l]) => <option key={v} value={v}>{tr(l)}</option>)}
        </select>
        <button onClick={loadApplications} className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300">{tr("Refresh")}</button>
      </div>

      {error && <div className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 px-4 py-3 text-sm">{tr(error)}</div>}

      <div className={`${cardClass} overflow-hidden`}>
        {loading ? (
          <div className="p-10 text-center text-slate-500">{tr("Loading applications...")}</div>
        ) : applications.length === 0 ? (
          <div className="p-10 text-center text-slate-500">{tr("No applications found.")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700/50 text-left text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{tr("Application")}</th>
                  <th className="px-4 py-3">{tr("Student")}</th>
                  <th className="px-4 py-3">{tr("Class")}</th>
                  <th className="px-4 py-3">{tr("Parent")}</th>
                  <th className="px-4 py-3">{tr("Type")}</th>
                  <th className="px-4 py-3">{tr("Docs")}</th>
                  <th className="px-4 py-3">{tr("Status")}</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {applications.map(a => (
                  <tr key={a.application_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                    <td className="px-4 py-3 font-mono text-xs">{a.application_number}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{a.student?.full_name}</div>
                      <div className="text-xs text-slate-500">{a.student?.student_number || tr("Not issued")}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{a.student?.class_name} {a.student?.academic_year && `(${a.student.academic_year})`}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{a.primary_parent?.full_name || "—"}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{tr(ADMISSION_TYPE_LABELS[a.admission_type] || a.admission_type)}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{a.document_count}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[a.status] || ""}`}>{tr(a.status.replace(/_/g, " "))}</span>
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => openDetail(a.application_id)} className="text-sm font-semibold text-teal-600 hover:text-teal-700">{tr("Review")}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(detailLoading || detail) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => { setDetail(null); setDetailLoading(false); }}>
          <div className={`${cardClass} h-full w-full max-w-2xl overflow-y-auto p-6`} onClick={e => e.stopPropagation()}>
            {detailLoading || !detail ? (
              <div className="p-10 text-center text-slate-500">{tr("Loading...")}</div>
            ) : (
              <>
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">{detail.application_number}</h2>
                    <p className="text-sm text-slate-500">
                      {detail.student.user.full_name} · {detail.student.current_class?.class_name} ({detail.student.current_class?.academic_year})
                    </p>
                  </div>
                  <button onClick={() => setDetail(null)} aria-label={tr("Close")} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
                </div>

                <div className="flex flex-wrap gap-2 mb-4">
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLES[detail.status] || ""}`}>{tr(detail.status.replace(/_/g, " "))}</span>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-3 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300">{tr(ADMISSION_TYPE_LABELS[detail.admission_type])}</span>
                  {detail.rejection_reason && <span className="text-xs text-rose-600">{detail.rejection_reason}</span>}
                  {["INCOMPLETE", "PENDING_APPROVAL"].includes(detail.status) && (
                    <button
                      type="button"
                      onClick={resendCredentials}
                      disabled={credentialBusy}
                      className="rounded-full border border-teal-300 px-3 py-1 text-xs font-semibold text-teal-700 disabled:opacity-50 dark:border-teal-700 dark:text-teal-300"
                    >
                      {tr(credentialBusy ? "Resending..." : "Resend credentials")}
                    </button>
                  )}
                </div>
                {credentialMessage && (
                  <div role="status" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                    {tr(credentialMessage)}
                  </div>
                )}

                <AdmissionCredentialDeliverySection
                  applicationId={detail.application_id}
                  status={detail.status}
                  noGuardianAvailable={Boolean(detail.no_guardian_available)}
                  focusReportId={focusReportId}
                />

                {detail.rejection_reason && (
                  <section className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
                    <strong>{tr("Principal reason")}:</strong> {detail.rejection_reason}
                  </section>
                )}

                {detail.existing_number_issued_too_early && (
                  <section className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                    This application already has an existing student number although it is not approved and active.
                  </section>
                )}

                {detail.timeline && detail.timeline.length > 0 && (
                  <section className="mb-6">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-2">{tr("Timeline")}</h3>
                    <div className="space-y-2">
                      {detail.timeline.map((entry) => (
                        <div key={entry.log_id} className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700">
                          <div className="font-semibold text-slate-700 dark:text-slate-200">
                            {entry.action.replace(/_/g, " ")}
                          </div>
                          <div className="text-slate-500">
                            {entry.actor?.full_name || tr("System")} · {new Date(entry.at).toLocaleString()}
                          </div>
                          {typeof entry.details?.reason === "string" && (
                            <div className="mt-1 text-slate-700 dark:text-slate-300">{entry.details.reason}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="mb-6">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-2">{tr("Student")}</h3>
                  <div className="grid gap-1 text-sm sm:grid-cols-2">
                    <div><span className="text-slate-500">{tr("Name:")}</span> {detail.student.user.full_name}</div>
                    <div><span className="text-slate-500">{tr("Student #:")}</span> {detail.student.student_number || tr("Not issued")}</div>
                    <div><span className="text-slate-500">{tr("Gender / DOB:")}</span> {tr(detail.student.gender || "")} · {detail.student.date_of_birth?.slice(0, 10)}</div>
                    <div><span className="text-slate-500">{tr("Email:")}</span> {detail.student.user.email}</div>
                    {detail.student.home_address && <div className="sm:col-span-2"><span className="text-slate-500">{tr("Address:")}</span> {detail.student.home_address}</div>}
                    {detail.student.emergency_contact_name && <div><span className="text-slate-500">{tr("Emergency:")}</span> {detail.student.emergency_contact_name} {detail.student.emergency_contact_phone}</div>}
                  </div>
                </section>

                {detail.no_guardian_available ? (
                  <section className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300 mb-2">
                      {tr("No Guardian Exception")}
                    </h3>
                    <div className="space-y-1 text-sm text-amber-900 dark:text-amber-100">
                      <div><span className="font-semibold">{tr("Reason:")}</span> {detail.guardian_exception_reason || "—"}</div>
                      {detail.guardian_exception_note && (
                        <div><span className="font-semibold">{tr("Note:")}</span> {detail.guardian_exception_note}</div>
                      )}
                      <div className="text-xs font-medium">
                        {detail.guardian_exception_approved
                          ? tr("Explicitly approved by Principal.")
                          : tr("Requires explicit Principal approval.")}
                      </div>
                    </div>
                  </section>
                ) : (
                  <section className="mb-6">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-2">{tr("Parents / Guardians")}</h3>
                    <div className="space-y-1 text-sm">
                      {detail.student.student_parents.map((sp, i) => (
                        <div key={i} className="flex justify-between rounded-lg bg-slate-50 dark:bg-slate-700/40 px-3 py-2">
                          <span>{sp.parent.user.full_name} <span className="text-slate-500">({tr(sp.relationship || "")})</span></span>
                          <span className="text-slate-500">{sp.parent.user.email} {sp.parent.user.phone_number}</span>
                          {sp.is_primary_contact && <span className="text-xs font-semibold text-teal-600">{tr("Primary")}</span>}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {detail.student.academic_records.length > 0 && (
                  <section className="mb-6">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-2">{tr("Previous Academic Records")}</h3>
                    {detail.student.academic_records.map(r => (
                      <div key={r.record_id} className="text-sm rounded-lg bg-slate-50 dark:bg-slate-700/40 px-3 py-2 mb-1">
                        {r.school_name} · {tr("Grade")} {r.grade} · {r.academic_year}
                      </div>
                    ))}
                  </section>
                )}

                <section className="mb-6">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">{tr("Documents")}</h3>
                    {!["ACTIVE", "REJECTED"].includes(detail.status) && (
                      <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-teal-600">
                        <Upload className="h-3.5 w-3.5" /> {tr(uploading ? "Uploading..." : "Upload document")}
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          className="hidden"
                          disabled={uploading}
                          onChange={e => {
                            const file = e.target.files?.[0];
                            if (file) handleDocUpload(detail.application_id, file, "BIRTH_CERTIFICATE");
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                  </div>
                  {detail.documents.length === 0 ? (
                    <p className="text-sm text-slate-500">{tr("No documents uploaded yet.")}</p>
                  ) : (
                    <div className="space-y-3">
                      {detail.documents.map(doc => (
                        <div key={doc.document_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{doc.file_name}</div>
                                <div className="text-xs text-slate-500">{tr(DOCUMENT_TYPE_LABELS[doc.document_type] || doc.document_type)} · {(doc.file_size / 1024).toFixed(0)} KB · {new Date(doc.created_at).toLocaleDateString(language === "am" ? "am-ET" : "en-US")}</div>
                              </div>
                            </div>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${DOC_STATUS_STYLES[doc.verification_status] || ""}`}>{tr(doc.verification_status.replace(/_/g, " "))}</span>
                          </div>
                          {doc.verification_comment && <p className="mt-1 text-xs text-slate-500">{doc.verification_comment}</p>}
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => previewDocument(doc)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                            >
                              <Info className="h-3.5 w-3.5" /> Preview
                            </button>
                            <button
                              onClick={() => {
                                fetch(admissionsApi.downloadUrl(doc.document_id), { headers: authHeaders() })
                                  .then(r => r.blob())
                                  .then(b => {
                                    const url = URL.createObjectURL(b);
                                    const a = document.createElement("a");
                                    a.href = url; a.download = doc.file_name; a.click();
                                    URL.revokeObjectURL(url);
                                  });
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:underline"
                            >
                              <Download className="h-3.5 w-3.5" /> {tr("Download")}
                            </button>
                            <input
                              placeholder={tr("Comment (required for reject/correction)")}
                              value={docComment[doc.document_id] || ""}
                              onChange={e => setDocComment(c => ({ ...c, [doc.document_id]: e.target.value }))}
                              className="flex-1 min-w-[140px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-2 py-1 text-xs"
                            />
                            {canVerifyDocuments && (
                              <button disabled={busyId === doc.document_id} onClick={() => docAction(doc.document_id, "verify")} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50">{tr("Verify")}</button>
                            )}
                            <button disabled={busyId === doc.document_id} onClick={() => docAction(doc.document_id, "reject")} className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50">{tr("Reject")}</button>
                            <button disabled={busyId === doc.document_id} onClick={() => docAction(doc.document_id, "request-correction")} className="rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50">{tr("Correction")}</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {detail.student && detail.status === "ACTIVE" && detail.student.user.is_active && (
                  <section className="mb-6">
                    <button
                      onClick={() => setIdCardOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                    >
                      <IdCard className="h-4 w-4" /> {tr("Generate ID Card")}
                    </button>
                  </section>
                )}

                {canApprove && !["ACTIVE", "REJECTED"].includes(detail.status) && (
                  <section className="border-t border-slate-200 dark:border-slate-700 pt-4 flex flex-wrap gap-2">
                    <button disabled={busyId === -1} onClick={() => applicationAction("approve")} className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                      <ShieldCheck className="h-4 w-4" /> Approve admission
                    </button>
                    <button disabled={busyId === -1} onClick={() => applicationAction("request-information")} className="rounded-xl border border-teal-300 dark:border-teal-700 px-4 py-2 text-sm font-semibold text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900/30 disabled:opacity-50">
                      Request information
                    </button>
                    <button disabled={busyId === -1} onClick={() => applicationAction("reject")} className="rounded-xl border border-rose-300 dark:border-rose-700 px-4 py-2 text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 disabled:opacity-50">
                      Reject
                    </button>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {previewUrl && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 p-4" onClick={() => {
          URL.revokeObjectURL(previewUrl);
          setPreviewUrl(null);
          setPreviewName("");
        }}>
          <div className={`${cardClass} flex h-[85vh] w-full max-w-5xl flex-col p-4`} onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="truncate text-sm font-bold">{previewName}</h2>
              <button type="button" onClick={() => {
                URL.revokeObjectURL(previewUrl);
                setPreviewUrl(null);
                setPreviewName("");
              }} className="text-sm text-slate-500">Close</button>
            </div>
            <iframe title={previewName} src={previewUrl} className="min-h-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-700" />
          </div>
        </div>
      )}

      {idCardOpen && detail && buildIdCardStudent(detail) && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 px-4 backdrop-blur-sm"
          onClick={() => setIdCardOpen(false)}
        >
          <div
            className={`${cardClass} w-full max-w-lg p-6 shadow-xl`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tr("Student ID Card")}</h2>
              <button
                onClick={() => setIdCardOpen(false)}
                className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                {tr("Close")}
              </button>
            </div>
            <StudentIdCard
              student={buildIdCardStudent(detail)!}
              className={detail.student?.current_class?.class_name}
              academicYear={detail.student?.current_class?.academic_year}
            />
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => printIdCard(
                  buildIdCardStudent(detail)!,
                  detail.student?.current_class?.class_name,
                  detail.student?.current_class?.academic_year,
                  language
                )}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700"
              >
                <Download className="h-4 w-4" /> {tr("Print / Save PDF")}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingAction && detail && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => { if (!actionBusy) setPendingAction(null); }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {(() => {
              const config = {
                approve: {
                  icon: ShieldCheck,
                  iconWrap: "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400",
                  title: "Approve admission?",
                  description: `This will activate the student account for ${detail.student?.user?.full_name || "the student"} and mark application ${detail.application_number} as ACTIVE.`,
                  confirmLabel: "Approve & activate",
                  confirmClass: "bg-emerald-600 hover:bg-emerald-700",
                },
                reject: {
                  icon: XCircle,
                  iconWrap: "bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400",
                  title: "Reject application?",
                  description: "For NEW or TRANSFER applications, the application-created accounts and personal records will be removed while the audit record remains. RETURNING applications preserve the existing student and parent accounts.",
                  confirmLabel: "Reject application",
                  confirmClass: "bg-rose-600 hover:bg-rose-700",
                },
                "request-information": {
                  icon: Info,
                  iconWrap: "bg-teal-100 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400",
                  title: "Request more information",
                  description: "The application will be moved back to INCOMPLETE until the missing information is provided.",
                  confirmLabel: "Send request",
                  confirmClass: "bg-teal-600 hover:bg-teal-700",
                },
              }[pendingAction.action];
              const Icon = config.icon;
              const needsReason = pendingAction.action !== "approve";

              return (
                <>
                  <div className="flex items-start gap-4 px-6 pt-6 pb-4">
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${config.iconWrap}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">{tr(config.title)}</h3>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{tr(config.description)}</p>
                    </div>
                    <button
                      onClick={() => { if (!actionBusy) setPendingAction(null); }}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition"
                      aria-label={tr("Close")}
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="px-6 pb-4">
                    {pendingAction.action === "approve" && detail.no_guardian_available && (
                      <label className="mb-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={Boolean(pendingAction.approveGuardianException)}
                          onChange={(e) => setPendingAction((prev) => prev ? { ...prev, approveGuardianException: e.target.checked } : prev)}
                        />
                        <span>
                          {tr("I explicitly approve the no-guardian exception")} ({detail.guardian_exception_reason || "—"}).
                        </span>
                      </label>
                    )}
                    {needsReason ? (
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                          {tr(pendingAction.action === "reject" ? "Rejection reason" : "Information needed")} <span className="text-rose-500">*</span>
                        </label>
                        <textarea
                          autoFocus
                          rows={3}
                          value={pendingAction.reason}
                          onChange={e => setPendingAction(p => p ? { ...p, reason: e.target.value } : p)}
                          placeholder={tr(pendingAction.action === "reject"
                            ? "e.g. Documents are incomplete or unreadable..."
                            : "e.g. Please provide a clearer copy of the birth certificate...")}
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        {tr("Student will be able to sign in immediately after approval.")}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 border-t border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 px-6 py-4">
                    <button
                      onClick={() => setPendingAction(null)}
                      disabled={actionBusy}
                      className="w-full sm:w-auto rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition"
                    >
                      {tr("Cancel")}
                    </button>
                    <button
                      onClick={submitApplicationAction}
                      disabled={actionBusy || (needsReason && !pendingAction.reason.trim())}
                      className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold text-white transition disabled:opacity-50 disabled:cursor-not-allowed ${config.confirmClass}`}
                    >
                      {actionBusy && (
                        <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                        </svg>
                      )}
                      {tr(actionBusy ? "Processing..." : config.confirmLabel)}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
