"use client";

import { useCallback, useEffect, useState } from "react";
import { admissionsApi } from "@/lib/api";
import ApplicationsPage from "@/app/registeral/applications/page";
import { toast } from "@/components/Toast";
import { useRegistrarTranslation } from "@/translations/registrar";

type PromotionEligibility = {
  overall_average?: number | null;
  missing_grades?: unknown[];
  failed_subjects?: Array<{ subject: string; mark: number }>;
  disciplinary_holds?: unknown[];
  attendance?: { attendance_rate: number | null; total_records: number; present_records: number };
  pending_payment_warnings?: unknown[];
};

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
    eligibility?: PromotionEligibility;
  };
  student: {
    student_id: number;
    student_number: string | null;
    full_name: string;
    class_name?: string;
    current_stream?: string | null;
  };
};

export default function PrincipalAdmissionsPage() {
  const tr = useRegistrarTranslation();
  const [tab, setTab] = useState<"APPLICATIONS" | "RETURNING">("APPLICATIONS");
  const [requests, setRequests] = useState<ReturningRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [reasonById, setReasonById] = useState<Record<number, string>>({});

  const loadReturning = useCallback(async () => {
    setLoading(true);
    try {
      const response = await admissionsApi.get("/returning-requests?status=PENDING_APPROVAL");
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(tr(body?.error || "Unable to load returning requests."));
      setRequests(body.data || []);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? tr(error.message) : tr("Unable to load returning requests."));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    if (tab === "RETURNING") void loadReturning();
  }, [tab, loadReturning]);

  async function decide(requestId: number, action: "approve" | "reject") {
    const reason = (reasonById[requestId] || "").trim();
    const request = requests.find((item) => item.promotion_request_id === requestId);
    if ((action === "reject" || (action === "approve" && request?.second_repeat_flag)) && reason.length < 3) {
      toast.error(tr(action === "reject" ? "A rejection reason is required." : "A Principal reason is required to approve a second or later repeat."));
      return;
    }
    try {
      const response = await admissionsApi.patch(`/returning-requests/${requestId}/${action}`, {
        reason: reason || undefined,
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(tr(body?.error || "Unable to review request."));
      toast.success(tr(action === "approve" ? "Returning request approved." : "Returning request rejected."));
      await loadReturning();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? tr(error.message) : tr("Unable to review request."));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex gap-2 rounded-xl border border-slate-200 p-1 dark:border-slate-700">
        <button type="button" onClick={() => setTab("APPLICATIONS")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "APPLICATIONS" ? "bg-teal-700 text-white" : "text-slate-600 dark:text-slate-300"}`}>
          {tr("Admissions")}
        </button>
        <button type="button" onClick={() => setTab("RETURNING")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "RETURNING" ? "bg-teal-700 text-white" : "text-slate-600 dark:text-slate-300"}`}>
          {tr("Returning Students")}
        </button>
      </div>

      {tab === "APPLICATIONS" ? <ApplicationsPage /> : (
        <section className="space-y-4">
          {loading ? (
            <p className="text-sm text-slate-500">{tr("Loading returning-student requests...")}</p>
          ) : requests.length === 0 ? (
            <p className="rounded-xl border border-slate-200 p-5 text-sm text-slate-500 dark:border-slate-700">
              {tr("No pending returning-student requests.")}
            </p>
          ) : requests.map((request) => {
            const eligibility = request.submitted_snapshot?.eligibility;
            return (
              <article key={request.promotion_request_id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="font-bold">{request.student.full_name}</p>
                    <p className="text-xs text-slate-500">{request.student.student_number || tr("Not issued")}</p>
                    <p className="text-xs text-slate-500">{request.student.class_name} · {tr("Academic year")}: {request.source_academic_year}</p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                    {tr(request.request_type)} · {tr("Grade")} {request.source_grade} → {request.target_grade}
                    {request.target_stream ? ` · ${tr(request.target_stream === "NATURAL_SCIENCE" ? "Natural Science" : "Social Science")}` : ""}
                  </span>
                </div>
                {eligibility && (
                  <div className="mt-4 grid gap-2 text-sm md:grid-cols-3">
                    <p>{tr("Overall average")}: <strong>{eligibility.overall_average ?? "—"}%</strong></p>
                    <p>{tr("Missing grades")}: <strong>{eligibility.missing_grades?.length || 0}</strong></p>
                    <p>{tr("Failed subjects")}: <strong>{eligibility.failed_subjects?.length || 0}</strong></p>
                    <p>{tr("Disciplinary holds (promotion only)")}: <strong>{eligibility.disciplinary_holds?.length || 0}</strong></p>
                    <p>{tr("Attendance")}: <strong>{eligibility.attendance?.attendance_rate === null
                      ? tr("No attendance records")
                      : `${eligibility.attendance?.attendance_rate ?? "—"}%`}</strong></p>
                    <p>{tr("Pending fee items (informational)")}: <strong>{eligibility.pending_payment_warnings?.length || 0}</strong></p>
                  </div>
                )}
                {eligibility?.failed_subjects?.map((item) => (
                  <p key={item.subject} className="mt-2 text-sm text-rose-700 dark:text-rose-300">
                    {item.subject}: {item.mark}%
                  </p>
                ))}
                {!!eligibility?.disciplinary_holds?.length && (
                  <p className="mt-2 text-sm text-amber-800 dark:text-amber-200">
                    {tr("An active or pending disciplinary hold blocks promotion only; it does not block an otherwise eligible repeat.")}
                  </p>
                )}
                {request.second_repeat_flag && (
                  <p className="mt-3 rounded-lg bg-rose-50 p-2 text-xs font-semibold text-rose-700 dark:bg-rose-900/20">
                    {tr("This is a second or later repeat and requires a recorded Principal reason for approval.")}
                  </p>
                )}
                <textarea
                  value={reasonById[request.promotion_request_id] || ""}
                  onChange={(event) => setReasonById((current) => ({
                    ...current,
                    [request.promotion_request_id]: event.target.value,
                  }))}
                  placeholder={tr(request.second_repeat_flag ? "Principal reason required" : "Approval/rejection reason")}
                  className="mt-4 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
                />
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => decide(request.promotion_request_id, "approve")}
                    className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
                    {tr("Approve")}
                  </button>
                  <button type="button" onClick={() => decide(request.promotion_request_id, "reject")}
                    className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white">
                    {tr("Reject")}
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
