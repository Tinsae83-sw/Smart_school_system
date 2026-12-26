"use client";

import React, { useCallback, useEffect, useState } from "react";
import { vpAcademicApi } from "@/lib/api";

type AssignmentRequest = {
  request_id: number;
  academic_year: string;
  credit_hour: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  qualification_warning?: string | null;
  review_reason?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  teacher?: {
    teacher_id: number;
    department?: string | null;
    user?: { user_id: number; full_name: string; email?: string };
  };
  subject?: { subject_id: number; subject_name: string; subject_code?: string; department?: string | null };
  school_class?: {
    class_id: number;
    class_name: string;
    academic_year?: string;
    grade_level?: number | null;
    stream?: string | null;
  };
};

type ListResponse = {
  requests: AssignmentRequest[];
  counts: { pending: number; approved: number; rejected: number };
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function CourseAssignmentsPage() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AssignmentRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await vpAcademicApi.get(`/course-assignments?${params.toString()}`);
      if (res.ok) {
        setData(await res.json());
      } else {
        setStatusMessage({ type: "error", text: "Failed to load assignment requests." });
      }
    } catch {
      setStatusMessage({ type: "error", text: "Failed to load assignment requests." });
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(fetchRequests, search ? 350 : 0);
    return () => clearTimeout(t);
  }, [fetchRequests, search]);

  async function handleApprove(request: AssignmentRequest) {
    if (!confirm(`Approve assignment of ${request.teacher?.user?.full_name || "teacher"} to ${request.subject?.subject_name || "subject"} (${request.school_class?.class_name || "class"})?`)) return;
    setBusyId(request.request_id);
    try {
      const res = await vpAcademicApi.post(`/course-assignments/${request.request_id}/approve`, {});
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", text: "Assignment approved and teacher notified." });
        window.dispatchEvent(new Event("vp-academic:refresh-notifications"));
        await fetchRequests();
      } else {
        setStatusMessage({ type: "error", text: body.error || "Failed to approve assignment." });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject() {
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      setStatusMessage({ type: "error", text: "Please provide a rejection reason (min 3 characters)." });
      return;
    }
    setBusyId(rejectTarget.request_id);
    try {
      const res = await vpAcademicApi.post(`/course-assignments/${rejectTarget.request_id}/reject`, {
        reason: rejectReason.trim(),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", text: "Assignment rejected and teacher notified." });
        window.dispatchEvent(new Event("vp-academic:refresh-notifications"));
        setRejectTarget(null);
        setRejectReason("");
        await fetchRequests();
      } else {
        setStatusMessage({ type: "error", text: body.error || "Failed to reject assignment." });
      }
    } finally {
      setBusyId(null);
    }
  }

  const requests = data?.requests || [];
  const counts = data?.counts || { pending: 0, approved: 0, rejected: 0 };
  const pagination = data?.pagination;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Course Assignment Approvals</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Review teacher-course assignments submitted by department heads and make approval decisions.
        </p>
      </div>

      {statusMessage && (
        <div className={`rounded-xl border px-4 py-2.5 text-sm ${statusMessage.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
          {statusMessage.text}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {([
          ["PENDING", counts.pending, "Pending review"],
          ["APPROVED", counts.approved, "Approved"],
          ["REJECTED", counts.rejected, "Rejected"],
        ] as const).map(([key, value, label]) => (
          <button
            key={key}
            onClick={() => { setStatusFilter(key); setPage(1); }}
            className={`rounded-xl border p-4 text-left transition ${statusFilter === key ? "border-teal-400 bg-teal-50 dark:bg-teal-900/20" : "border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700"}`}
          >
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 dark:border-slate-700 px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Assignment Requests</h2>
          <div className="flex-1" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search teacher, subject or class..."
            className="w-full sm:w-72 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-2 text-sm"
          />
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading...</div>
        ) : requests.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No assignment requests found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-700/50 dark:text-slate-400">
                  <th className="px-5 py-3">Teacher</th>
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3">Subject</th>
                  <th className="px-5 py-3">Class</th>
                  <th className="px-5 py-3">Year</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Details</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {requests.map((r) => (
                  <tr key={r.request_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                    <td className="px-5 py-3 text-sm font-medium text-slate-900 dark:text-white">
                      {r.teacher?.user?.full_name || "—"}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300">{r.teacher?.department || r.subject?.department || "—"}</td>
                    <td className="px-5 py-3 text-sm text-slate-900 dark:text-white">
                      {r.subject?.subject_name || "—"}
                      {r.subject?.subject_code ? <span className="ml-1 text-xs text-slate-400">({r.subject.subject_code})</span> : null}
                    </td>
                    <td className="px-5 py-3 text-sm text-slate-900 dark:text-white">
                      {r.school_class?.class_name || "—"}
                      {r.school_class?.grade_level ? <span className="ml-1 text-xs text-slate-400">G{r.school_class.grade_level}</span> : null}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">{r.academic_year}</td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLES[r.status] || ""}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500 max-w-[220px]">
                      {r.status === "REJECTED" && r.review_reason ? (
                        <span className="text-rose-600">Reason: {r.review_reason}</span>
                      ) : r.qualification_warning ? (
                        <span className="text-amber-600">{r.qualification_warning}</span>
                      ) : (
                        <span>{new Date(r.created_at).toLocaleDateString()}</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {r.status === "PENDING" ? (
                        <div className="flex gap-2">
                          <button
                            disabled={busyId === r.request_id}
                            onClick={() => handleApprove(r)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            disabled={busyId === r.request_id}
                            onClick={() => { setRejectTarget(r); setRejectReason(""); }}
                            className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:bg-slate-700 dark:text-rose-300"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">{r.reviewed_at ? new Date(r.reviewed_at).toLocaleDateString() : "—"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-700 px-5 py-3 text-sm">
            <span className="text-xs text-slate-500">Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</span>
            <div className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-300 px-3 py-1 text-xs disabled:opacity-40 dark:border-slate-600">Previous</button>
              <button disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-3 py-1 text-xs disabled:opacity-40 dark:border-slate-600">Next</button>
            </div>
          </div>
        )}
      </div>

      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 dark:bg-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Reject Assignment</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {rejectTarget.teacher?.user?.full_name} → {rejectTarget.subject?.subject_name} ({rejectTarget.school_class?.class_name})
            </p>
            <label className="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-300">Rejection reason *</label>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700"
              placeholder="Explain why this assignment is rejected..."
            />
            <div className="mt-4 flex justify-end gap-3">
              <button onClick={() => setRejectTarget(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-300">Cancel</button>
              <button
                onClick={handleReject}
                disabled={busyId === rejectTarget.request_id}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Reject Assignment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
