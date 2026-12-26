"use client";

import { useEffect, useState } from "react";
import { admissionsApi } from "@/lib/api";
import ApplicationsPage from "@/app/registeral/applications/page";
import { toast } from "@/components/Toast";

type ReturningRequest = {
  promotion_request_id: number;
  request_type: "PROMOTION" | "REPEAT";
  status: string;
  source_grade: number;
  target_grade: number;
  source_academic_year: string;
  target_academic_year: string;
  target_stream?: string | null;
  second_repeat_flag: boolean;
  submitted_at: string;
  decision_reason?: string | null;
  submitted_snapshot?: {
    eligibility?: {
      overall_average?: number | null;
      missing_grades?: unknown[];
      disciplinary_holds?: unknown[];
    };
  };
  student: {
    student_id: number;
    student_number: string | null;
    full_name: string;
  };
};

export default function PrincipalAdmissionsPage() {
  const [tab, setTab] = useState<"APPLICATIONS" | "RETURNING">("APPLICATIONS");
  const [requests, setRequests] = useState<ReturningRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [reasonById, setReasonById] = useState<Record<number, string>>({});

  async function loadReturning() {
    setLoading(true);
    try {
      const response = await admissionsApi.get("/returning-requests?status=PENDING_APPROVAL");
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Unable to load returning requests.");
      setRequests(body.data || []);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Unable to load returning requests.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (tab === "RETURNING") void loadReturning();
  }, [tab]);

  async function decide(requestId: number, action: "approve" | "reject") {
    const reason = (reasonById[requestId] || "").trim();
    if (action === "reject" && reason.length < 3) {
      toast.error("A rejection reason is required.");
      return;
    }
    try {
      const response = await admissionsApi.patch(`/returning-requests/${requestId}/${action}`, {
        reason: reason || undefined,
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Unable to review request.");
      toast.success(action === "approve" ? "Returning request approved." : "Returning request rejected.");
      await loadReturning();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Unable to review request.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex gap-2 rounded-xl border border-slate-200 p-1 dark:border-slate-700">
        <button type="button" onClick={() => setTab("APPLICATIONS")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "APPLICATIONS" ? "bg-teal-700 text-white" : "text-slate-600 dark:text-slate-300"}`}>
          Admissions
        </button>
        <button type="button" onClick={() => setTab("RETURNING")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "RETURNING" ? "bg-teal-700 text-white" : "text-slate-600 dark:text-slate-300"}`}>
          Returning Students
        </button>
      </div>

      {tab === "APPLICATIONS" ? <ApplicationsPage /> : (
        <section className="space-y-4">
          {loading ? (
            <p className="text-sm text-slate-500">Loading returning-student requests...</p>
          ) : requests.length === 0 ? (
            <p className="rounded-xl border border-slate-200 p-5 text-sm text-slate-500 dark:border-slate-700">
              No pending returning-student requests.
            </p>
          ) : requests.map((request) => {
            const eligibility = request.submitted_snapshot?.eligibility;
            return (
              <article key={request.promotion_request_id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="font-bold">{request.student.full_name}</p>
                    <p className="text-xs text-slate-500">{request.student.student_number || "Not issued"}</p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                    {request.request_type} · Grade {request.source_grade} → {request.target_grade}
                  </span>
                </div>
                {eligibility && (
                  <div className="mt-4 grid gap-2 text-sm md:grid-cols-3">
                    <p>Overall average: <strong>{eligibility.overall_average ?? "—"}%</strong></p>
                    <p>Missing grades: <strong>{eligibility.missing_grades?.length || 0}</strong></p>
                    <p>Disciplinary holds: <strong>{eligibility.disciplinary_holds?.length || 0}</strong></p>
                  </div>
                )}
                {request.second_repeat_flag && (
                  <p className="mt-3 rounded-lg bg-rose-50 p-2 text-xs font-semibold text-rose-700 dark:bg-rose-900/20">
                    This is a second repeat in the same grade and requires Principal review.
                  </p>
                )}
                <textarea
                  value={reasonById[request.promotion_request_id] || ""}
                  onChange={(event) => setReasonById((current) => ({
                    ...current,
                    [request.promotion_request_id]: event.target.value,
                  }))}
                  placeholder="Approval/rejection reason"
                  className="mt-4 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
                />
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => decide(request.promotion_request_id, "approve")}
                    className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
                    Approve
                  </button>
                  <button type="button" onClick={() => decide(request.promotion_request_id, "reject")}
                    className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white">
                    Reject
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
