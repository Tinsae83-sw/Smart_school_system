"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Search } from "lucide-react";
import { admissionsApi } from "@/lib/api";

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

const STATUS_STYLES: Record<string, string> = {
  PENDING_APPROVAL: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  ACTIVE: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  REJECTED: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  INCOMPLETE: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
};

const ADMISSION_TYPE_LABELS: Record<string, string> = {
  NEW_ADMISSION: "New admission",
  TRANSFER: "Transfer",
  RETURNING: "Returning",
};

export default function PrincipalAdmissionsPage() {
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [statusFilter, setStatusFilter] = useState("PENDING_APPROVAL");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (search) params.set("search", search);
      const res = await admissionsApi.get(`/applications?${params.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.error || "Failed to load applications.");
        return;
      }
      const payload = await res.json();
      setApplications(payload.data || []);
    } catch {
      setError("Failed to load applications.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  async function decide(application: ApplicationRow, action: "approve" | "reject") {
    let reason: string | undefined;
    if (action === "reject") {
      reason = window.prompt("Rejection reason (required):") || undefined;
      if (!reason) return;
    } else if (!window.confirm(`Approve ${application.student?.full_name || application.application_number}? The student account becomes active.`)) {
      return;
    }

    setBusyId(application.application_id);
    setError("");
    setNotice("");
    try {
      const res = await admissionsApi.patch(`/applications/${application.application_id}/${action}`, { reason });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error || "Action failed.");
        return;
      }
      setNotice(body?.message || "Application updated.");
      loadApplications();
    } catch {
      setError("Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Student Admissions</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Approve or reject new student registrations. A verified document set is needed before approval.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="PENDING_APPROVAL">Pending approval</option>
          <option value="INCOMPLETE">Information needed</option>
          <option value="ACTIVE">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
        <div className="flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or application number"
            className="bg-transparent text-sm outline-none"
          />
        </div>
      </div>

      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {notice && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</p>}

      {loading ? (
        <p className="text-sm text-slate-500">Loading applications...</p>
      ) : applications.length === 0 ? (
        <p className="rounded-xl bg-white px-4 py-6 text-sm text-slate-500 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
          No applications found.
        </p>
      ) : (
        <div className="space-y-3">
          {applications.map((application) => (
            <div
              key={application.application_id}
              className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {application.student?.full_name || "Unknown student"}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {application.application_number} · {ADMISSION_TYPE_LABELS[application.admission_type] || application.admission_type}
                    {application.student?.class_name ? ` · ${application.student.class_name}` : ""}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Parent: {application.primary_parent?.full_name || "—"}
                    {application.primary_parent?.email ? ` · ${application.primary_parent.email}` : ""}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Documents: {application.document_count} · Submitted {new Date(application.submitted_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[application.status] || "bg-slate-100 text-slate-700"}`}>
                    {application.status.replace(/_/g, " ")}
                  </span>
                  {!["ACTIVE", "REJECTED"].includes(application.status) && (
                    <>
                      <button
                        disabled={busyId === application.application_id}
                        onClick={() => decide(application, "approve")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <ShieldCheck className="h-4 w-4" /> Approve
                      </button>
                      <button
                        disabled={busyId === application.application_id}
                        onClick={() => decide(application, "reject")}
                        className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
