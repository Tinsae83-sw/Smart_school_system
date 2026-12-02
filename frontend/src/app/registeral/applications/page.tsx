"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Download, FileText, Plus, Search, ShieldCheck, Upload, X,
} from "lucide-react";
import { admissionsApi } from "@/lib/api";
import { getAuthenticatedRole, getToken } from "@/lib/auth";
import { cardClass, inputClass, readError } from "../components/shared";

type ApplicationRow = {
  application_id: number;
  application_number: string;
  status: string;
  admission_type: string;
  submitted_at: string;
  student: {
    student_id: number;
    student_number: string;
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
  submitted_at: string;
  student: {
    student_id: number;
    student_number: string;
    gender?: string;
    date_of_birth?: string;
    home_address?: string;
    emergency_contact_name?: string;
    emergency_contact_phone?: string;
    student_phone?: string;
    student_email?: string;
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
};

const STATUS_STYLES: Record<string, string> = {
  PENDING_APPROVAL: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  ACTIVE: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  REJECTED: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  INCOMPLETE: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
};

const DOC_STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700",
  VERIFIED: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-rose-50 text-rose-700",
  CORRECTION_REQUIRED: "bg-blue-50 text-blue-700",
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

export default function ApplicationsPage() {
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

  useEffect(() => {
    const role = getAuthenticatedRole();
    setCanApprove(role === "ADMIN" || role === "SUPER_ADMIN" || role === "PRINCIPAL");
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

  async function openDetail(id: number) {
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await admissionsApi.get(`/applications/${id}`);
      if (res.ok) setDetail((await res.json()).data);
      else setError(await readError(res, "Failed to load application."));
    } finally {
      setDetailLoading(false);
    }
  }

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

  async function applicationAction(action: "approve" | "reject" | "request-information") {
    if (!detail) return;
    const reason = action === "approve" ? undefined : window.prompt(
      action === "reject" ? "Rejection reason (required):" : "Information needed (required):"
    );
    if (action !== "approve" && !reason) return;
    if (action === "reject" && !window.confirm("Reject this application?")) return;
    if (action === "approve" && !window.confirm("Approve and activate the student account?")) return;

    setBusyId(-1);
    try {
      const res = await admissionsApi.patch(`/applications/${detail.application_id}/${action}`, { reason });
      if (!res.ok) {
        setError(await readError(res, "Action failed."));
        return;
      }
      await refreshDetail(detail.application_id);
      loadApplications();
    } finally {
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

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Admission Applications</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Review registrations, verify documents, and approve admissions.</p>
        </div>
        <Link
          href="/registeral/register"
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        >
          <Plus className="h-4 w-4" /> New Application
        </Link>
      </div>

      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === "Enter" && loadApplications()}
            placeholder="Search name, application #, email..."
            className={`${inputClass} !mt-0 pl-9`}
          />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm">
          <option value="">All statuses</option>
          {["PENDING_APPROVAL", "INCOMPLETE", "ACTIVE", "REJECTED", "SUSPENDED"].map(s => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
        </select>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm">
          <option value="">All admission types</option>
          {Object.entries(ADMISSION_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button onClick={loadApplications} className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300">Refresh</button>
      </div>

      {error && <div className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 px-4 py-3 text-sm">{error}</div>}

      <div className={`${cardClass} overflow-hidden`}>
        {loading ? (
          <div className="p-10 text-center text-slate-500">Loading applications...</div>
        ) : applications.length === 0 ? (
          <div className="p-10 text-center text-slate-500">No applications found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700/50 text-left text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Application</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Parent</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Docs</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {applications.map(a => (
                  <tr key={a.application_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                    <td className="px-4 py-3 font-mono text-xs">{a.application_number}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{a.student?.full_name}</div>
                      <div className="text-xs text-slate-500">{a.student?.student_number}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{a.student?.class_name} {a.student?.academic_year && `(${a.student.academic_year})`}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{a.primary_parent?.full_name || "—"}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{ADMISSION_TYPE_LABELS[a.admission_type] || a.admission_type}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{a.document_count}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[a.status] || ""}`}>{a.status.replace(/_/g, " ")}</span>
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => openDetail(a.application_id)} className="text-sm font-semibold text-orange-600 hover:text-orange-700">Review</button>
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
              <div className="p-10 text-center text-slate-500">Loading...</div>
            ) : (
              <>
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">{detail.application_number}</h2>
                    <p className="text-sm text-slate-500">
                      {detail.student.user.full_name} · {detail.student.current_class?.class_name} ({detail.student.current_class?.academic_year})
                    </p>
                  </div>
                  <button onClick={() => setDetail(null)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
                </div>

                <div className="flex flex-wrap gap-2 mb-4">
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLES[detail.status] || ""}`}>{detail.status.replace(/_/g, " ")}</span>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-3 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300">{ADMISSION_TYPE_LABELS[detail.admission_type]}</span>
                  {detail.rejection_reason && <span className="text-xs text-rose-600">{detail.rejection_reason}</span>}
                </div>

                <section className="mb-6">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-2">Student</h3>
                  <div className="grid gap-1 text-sm sm:grid-cols-2">
                    <div><span className="text-slate-500">Name:</span> {detail.student.user.full_name}</div>
                    <div><span className="text-slate-500">Student #:</span> {detail.student.student_number}</div>
                    <div><span className="text-slate-500">Gender / DOB:</span> {detail.student.gender} · {detail.student.date_of_birth?.slice(0, 10)}</div>
                    <div><span className="text-slate-500">Email:</span> {detail.student.user.email}</div>
                    {detail.student.home_address && <div className="sm:col-span-2"><span className="text-slate-500">Address:</span> {detail.student.home_address}</div>}
                    {detail.student.emergency_contact_name && <div><span className="text-slate-500">Emergency:</span> {detail.student.emergency_contact_name} {detail.student.emergency_contact_phone}</div>}
                  </div>
                </section>

                <section className="mb-6">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-2">Parents / Guardians</h3>
                  <div className="space-y-1 text-sm">
                    {detail.student.student_parents.map((sp, i) => (
                      <div key={i} className="flex justify-between rounded-lg bg-slate-50 dark:bg-slate-700/40 px-3 py-2">
                        <span>{sp.parent.user.full_name} <span className="text-slate-500">({sp.relationship})</span></span>
                        <span className="text-slate-500">{sp.parent.user.email} {sp.parent.user.phone_number}</span>
                        {sp.is_primary_contact && <span className="text-xs font-semibold text-orange-600">Primary</span>}
                      </div>
                    ))}
                  </div>
                </section>

                {detail.student.academic_records.length > 0 && (
                  <section className="mb-6">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-2">Previous Academic Records</h3>
                    {detail.student.academic_records.map(r => (
                      <div key={r.record_id} className="text-sm rounded-lg bg-slate-50 dark:bg-slate-700/40 px-3 py-2 mb-1">
                        {r.school_name} · Grade {r.grade} · {r.academic_year}
                      </div>
                    ))}
                  </section>
                )}

                <section className="mb-6">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">Documents</h3>
                    {!["ACTIVE", "REJECTED"].includes(detail.status) && (
                      <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-orange-600">
                        <Upload className="h-3.5 w-3.5" /> {uploading ? "Uploading..." : "Upload document"}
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
                    <p className="text-sm text-slate-500">No documents uploaded yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {detail.documents.map(doc => (
                        <div key={doc.document_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{doc.file_name}</div>
                                <div className="text-xs text-slate-500">{DOCUMENT_TYPE_LABELS[doc.document_type] || doc.document_type} · {(doc.file_size / 1024).toFixed(0)} KB · {new Date(doc.created_at).toLocaleDateString()}</div>
                              </div>
                            </div>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${DOC_STATUS_STYLES[doc.verification_status] || ""}`}>{doc.verification_status.replace(/_/g, " ")}</span>
                          </div>
                          {doc.verification_comment && <p className="mt-1 text-xs text-slate-500">{doc.verification_comment}</p>}
                          <div className="mt-2 flex flex-wrap items-center gap-2">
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
                              <Download className="h-3.5 w-3.5" /> Download
                            </button>
                            <input
                              placeholder="Comment (required for reject/correction)"
                              value={docComment[doc.document_id] || ""}
                              onChange={e => setDocComment(c => ({ ...c, [doc.document_id]: e.target.value }))}
                              className="flex-1 min-w-[140px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-2 py-1 text-xs"
                            />
                            <button disabled={busyId === doc.document_id} onClick={() => docAction(doc.document_id, "verify")} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50">Verify</button>
                            <button disabled={busyId === doc.document_id} onClick={() => docAction(doc.document_id, "reject")} className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50">Reject</button>
                            <button disabled={busyId === doc.document_id} onClick={() => docAction(doc.document_id, "request-correction")} className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50">Correction</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {canApprove && !["ACTIVE", "REJECTED"].includes(detail.status) && (
                  <section className="border-t border-slate-200 dark:border-slate-700 pt-4 flex flex-wrap gap-2">
                    <button disabled={busyId === -1} onClick={() => applicationAction("approve")} className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                      <ShieldCheck className="h-4 w-4" /> Approve admission
                    </button>
                    <button disabled={busyId === -1} onClick={() => applicationAction("request-information")} className="rounded-xl border border-blue-300 dark:border-blue-700 px-4 py-2 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 disabled:opacity-50">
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
    </div>
  );
}
