"use client";

import { useEffect, useState } from "react";
import { PTSA_API_BASE as API_BASE } from "@/lib/api";
import { getAuthenticatedRole, getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";

function ptsaFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const role = getAuthenticatedRole();
  const token = role ? getToken(role) : null;
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    (headers as Record<string, string>).Authorization = `Bearer ${token}`;
  }
  return fetch(`${API_BASE}${endpoint}`, { ...options, headers });
}

type SchoolImprovementPlan = {
  plan_id: number;
  title: string;
  description: string;
  goals: string[];
  start_date: string;
  end_date: string;
  status: string;
};

type SIPProgress = {
  initiative_id: number;
  initiative_name: string;
  description: string;
  status: string;
  completion_percentage: number;
  target_date: string;
};

type SICMeetingMinutes = {
  meeting_id: number;
  meeting_date: string;
  title: string;
  summary: string;
  key_decisions: unknown[];
  action_items: unknown[];
};

type AnnualReport = {
  report_id: number;
  year: number;
  academic_summary: string;
  financial_summary: string;
  infrastructure_summary: string;
  recommendations: string[];
  generated_at: string;
};

const INITIATIVE_STATUS_STYLES: Record<string, string> = {
  ON_TRACK: "bg-emerald-50 text-emerald-700",
  IN_PROGRESS: "bg-blue-50 text-blue-700",
  NOT_STARTED: "bg-slate-100 text-slate-600",
  DELAYED: "bg-amber-50 text-amber-700",
  COMPLETED: "bg-teal-50 text-teal-700",
};

const INITIATIVE_BAR_STYLES: Record<string, string> = {
  ON_TRACK: "bg-emerald-500",
  IN_PROGRESS: "bg-blue-500",
  NOT_STARTED: "bg-slate-300",
  DELAYED: "bg-amber-500",
  COMPLETED: "bg-teal-500",
};

function formatMinutesItem(item: unknown): string {
  if (typeof item === "string") return item;
  if (item && typeof item === "object") {
    const details = item as Record<string, unknown>;
    const parts = [details.decision, details.task, details.action, details.title]
      .filter((v): v is string => typeof v === "string" && v.length > 0);
    if (parts.length > 0) {
      const vote = typeof details.vote === "string" ? ` (${details.vote})` : "";
      return parts.join(" — ") + vote;
    }
    return JSON.stringify(item);
  }
  return String(item ?? "");
}

function statusLabel(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export default function SchoolImprovementPage() {
  const [sip, setSip] = useState<SchoolImprovementPlan | null>(null);
  const [sipProgress, setSipProgress] = useState<SIPProgress[]>([]);
  const [sicMinutes, setSicMinutes] = useState<SICMeetingMinutes[]>([]);
  const [annualReports, setAnnualReports] = useState<AnnualReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFeedbackForm, setShowFeedbackForm] = useState(false);
  const [feedbackText, setFeedbackText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadSICData();
  }, []);

  async function loadSICData() {
    setLoading(true);
    setError(null);
    try {
      const [sipRes, progressRes, minutesRes, reportsRes] = await Promise.all([
        ptsaFetch("/sic/improvement-plan"),
        ptsaFetch("/sic/progress"),
        ptsaFetch("/sic/meeting-minutes"),
        ptsaFetch("/sic/annual-reports"),
      ]);

      if (sipRes.status === 401 || sipRes.status === 403) {
        setError("You are not authorized to view this page. Please log in again.");
        return;
      }

      if (sipRes.ok) setSip(await sipRes.json());
      if (progressRes.ok) setSipProgress(await progressRes.json());
      if (minutesRes.ok) setSicMinutes(await minutesRes.json());
      if (reportsRes.ok) setAnnualReports(await reportsRes.json());
    } catch {
      setError("Failed to load school improvement data. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function submitFeedback() {
    if (!feedbackText.trim() || submitting) return;

    setSubmitting(true);
    try {
      const res = await ptsaFetch("/sic/feedback", {
        method: "POST",
        body: JSON.stringify({ feedback: feedbackText }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to submit feedback");
      }

      setFeedbackText("");
      setShowFeedbackForm(false);
      toast.success("Feedback submitted successfully!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit feedback. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">School Improvement Committee Oversight</h1>
          <p className="text-sm text-slate-500 mt-1">Monitor school improvement initiatives and plans</p>
        </div>
        <button
          onClick={() => setShowFeedbackForm(true)}
          className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
        >
          Submit Feedback
        </button>
      </div>

      {showFeedbackForm && (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Submit Feedback on School Improvement Plan</h2>
          <textarea
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder="Provide your feedback or suggestions on the school improvement plan..."
            className="w-full rounded-xl border border-slate-200 p-4 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none resize-none"
            rows={4}
          />
          <div className="flex gap-2 mt-4">
            <button
              onClick={submitFeedback}
              disabled={submitting || !feedbackText.trim()}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Submit Feedback"}
            </button>
            <button
              onClick={() => setShowFeedbackForm(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500">Loading school improvement data...</div>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 text-center">
          <p className="text-sm text-red-600">{error}</p>
          <button
            onClick={loadSICData}
            className="mt-4 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* School Improvement Plan */}
          {sip ? (
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-slate-900">School Improvement Plan</h2>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                  sip.status === "Active" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                }`}>
                  {sip.status}
                </span>
              </div>
              <p className="text-slate-900 font-medium mb-2">{sip.title}</p>
              <p className="text-sm text-slate-600 mb-4">{sip.description}</p>

              {sip.goals.length > 0 && (
                <div className="mb-4">
                  <p className="text-sm font-semibold text-slate-900 mb-2">Goals:</p>
                  <ul className="list-disc list-inside space-y-1 text-sm text-slate-600">
                    {sip.goals.map((goal, index) => (
                      <li key={index}>{goal}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex gap-4 text-sm text-slate-500">
                <span>Submitted: {sip.start_date ? new Date(sip.start_date).toLocaleDateString() : "—"}</span>
                <span>Approved: {sip.end_date ? new Date(sip.end_date).toLocaleDateString() : "—"}</span>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 text-center">
              <p className="text-sm text-slate-500">No school improvement plan has been published for the current academic year.</p>
            </div>
          )}

          {/* SIP Progress */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Improvement Initiative Progress</h2>
            {sipProgress.length === 0 ? (
              <p className="text-sm text-slate-400">No improvement initiatives found for the current plan.</p>
            ) : (
              <div className="space-y-4">
                {sipProgress.map((initiative) => {
                  const pct = Math.min(100, Math.max(0, initiative.completion_percentage ?? 0));
                  const badgeStyle = INITIATIVE_STATUS_STYLES[initiative.status] || "bg-slate-100 text-slate-600";
                  const barStyle = INITIATIVE_BAR_STYLES[initiative.status] || "bg-slate-300";
                  return (
                    <div key={initiative.initiative_id} className="rounded-xl bg-slate-50 p-4 border border-slate-200">
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex-1">
                          <p className="font-medium text-slate-900 text-sm">{initiative.initiative_name}</p>
                          {initiative.description && (
                            <p className="text-xs text-slate-500 mt-1">{initiative.description}</p>
                          )}
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${badgeStyle}`}>
                          {statusLabel(initiative.status)}
                        </span>
                      </div>
                      <div className="mt-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs text-slate-600">Progress</span>
                          <span className="text-xs font-semibold text-slate-900">{pct}%</span>
                        </div>
                        <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${barStyle}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      {initiative.target_date && (
                        <p className="text-xs text-slate-400 mt-2">Target: {new Date(initiative.target_date).toLocaleDateString()}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* SIC Meeting Minutes */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">SIC Meeting Minutes</h2>
            {sicMinutes.length === 0 ? (
              <p className="text-sm text-slate-400">No meeting minutes available.</p>
            ) : (
              <div className="space-y-4">
                {sicMinutes.map((minutes) => (
                  <div key={minutes.meeting_id} className="rounded-xl border border-slate-200 p-4 hover:border-teal-300 transition">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <p className="font-medium text-slate-900 text-sm">{minutes.title}</p>
                        <p className="text-xs text-slate-400 mt-1">
                          {minutes.meeting_date ? new Date(minutes.meeting_date).toLocaleDateString() : "—"}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm text-slate-600 mb-3 whitespace-pre-wrap">{minutes.summary}</p>

                    {minutes.key_decisions.length > 0 && (
                      <div className="mb-3">
                        <p className="text-xs font-semibold text-slate-900 mb-1">Key Decisions:</p>
                        <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
                          {minutes.key_decisions.map((decision, index) => (
                            <li key={index}>{formatMinutesItem(decision)}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {minutes.action_items.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-slate-900 mb-1">Action Items:</p>
                        <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
                          {minutes.action_items.map((item, index) => (
                            <li key={index}>{formatMinutesItem(item)}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Annual School Reports */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Annual School Reports</h2>
            {annualReports.length === 0 ? (
              <p className="text-sm text-slate-400">No annual reports available.</p>
            ) : (
              <div className="space-y-4">
                {annualReports.map((report) => (
                  <div key={report.report_id} className="rounded-xl border border-slate-200 p-4 hover:border-teal-300 transition">
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div>
                        <p className="font-medium text-slate-900 text-sm">Annual Report {report.year}</p>
                        <p className="text-xs text-slate-400 mt-1">
                          Generated: {report.generated_at ? new Date(report.generated_at).toLocaleDateString() : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-900 mb-1">Academic Summary:</p>
                        <p className="text-sm text-slate-600 whitespace-pre-wrap">{report.academic_summary}</p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-900 mb-1">Financial Summary:</p>
                        <p className="text-sm text-slate-600 whitespace-pre-wrap">{report.financial_summary}</p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-900 mb-1">Infrastructure Summary:</p>
                        <p className="text-sm text-slate-600 whitespace-pre-wrap">{report.infrastructure_summary}</p>
                      </div>
                      {report.recommendations.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-slate-900 mb-1">Recommendations:</p>
                          <ul className="list-disc list-inside space-y-1 text-sm text-slate-600">
                            {report.recommendations.map((rec, index) => (
                              <li key={index}>{rec}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
