"use client";

import { useCallback, useEffect, useState } from "react";
import { downloadAuthenticatedFile, ptsaFetch } from "@/lib/api";
import { toast } from "@/components/Toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";

type WoredaReport = {
  report_id: string | number;
  report_type: string;
  title: string;
  academic_year?: string;
  submission_date: string;
  status: string;
  summary: string;
  findings?: string[];
  action_required?: boolean;
  file_url?: string | null;
};

type PublicMetric = {
  metric_id: number;
  metric_name: string;
  value: string;
  category: string;
  last_updated: string;
};

type PolicyProposal = {
  proposal_id: number;
  title: string;
  description: string;
  category: string;
  priority?: string;
  status: string;
  submitted_date: string;
  response?: string | null;
};

function reportStatusBadge(status: string): string {
  const s = status.toLowerCase();
  if (s === "compliant" || s === "submitted" || s === "approved") {
    return "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
  }
  if (s === "non-compliant" || s === "rejected") {
    return "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300";
  }
  if (s.includes("pending") || s.includes("review")) {
    return "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
  }
  return "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300";
}

function proposalStatusBadge(status: string): string {
  const s = status.toLowerCase();
  if (s === "approved" || s === "implemented") {
    return "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
  }
  if (s === "under review") {
    return "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300";
  }
  if (s === "rejected") {
    return "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300";
  }
  return "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
}

export default function CompliancePage() {
  const { language } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";
  const [woredaReports, setWoredaReports] = useState<WoredaReport[]>([]);
  const [publicMetrics, setPublicMetrics] = useState<PublicMetric[]>([]);
  const [policyProposals, setPolicyProposals] = useState<PolicyProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showProposalForm, setShowProposalForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedReport, setSelectedReport] = useState<WoredaReport | null>(null);

  const [newProposal, setNewProposal] = useState({
    title: "",
    description: "",
    category: "General",
    priority: "MEDIUM",
  });

  const loadComplianceData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [reportsRes, metricsRes, proposalsRes] = await Promise.all([
        ptsaFetch("/compliance/woreda-reports"),
        ptsaFetch("/compliance/public-metrics"),
        ptsaFetch("/compliance/policy-proposals"),
      ]);

      if (!reportsRes.ok || !metricsRes.ok || !proposalsRes.ok) {
        setLoadError("Unable to load some compliance records. Please try again.");
      }

      if (reportsRes.ok) setWoredaReports(await reportsRes.json());
      if (metricsRes.ok) setPublicMetrics(await metricsRes.json());
      if (proposalsRes.ok) setPolicyProposals(await proposalsRes.json());
    } catch (error) {
      console.error("Error loading compliance data:", error);
      setLoadError("Failed to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadComplianceData();
  }, [loadComplianceData]);

  async function submitPolicyProposal() {
    if (!newProposal.title.trim() || !newProposal.description.trim()) {
      toast.error(t.fillTitleDesc);
      return;
    }

    setSubmitting(true);
    try {
      const res = await ptsaFetch("/compliance/policy-proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newProposal.title.trim(),
          description: newProposal.description.trim(),
          category: newProposal.category,
          priority: newProposal.priority,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.proposalFail);
        return;
      }
      setNewProposal({ title: "", description: "", category: "General", priority: "MEDIUM" });
      setShowProposalForm(false);
      await loadComplianceData();
      toast.success(t.proposalSuccess);
    } catch (error) {
      console.error("Error submitting proposal:", error);
      toast.error(t.proposalFail);
    } finally {
      setSubmitting(false);
    }
  }

  function translateStatus(status: string): string {
    if (status === "Submitted") return t.statusSubmitted;
    if (status === "Pending") return t.statusPending;
    if (status === "Under Review") return t.statusUnderReview;
    if (status === "Approved") return t.statusApproved;
    if (status === "Rejected") return t.statusRejected;
    return status;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.compTitle}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.compSubtitle}</p>
        </div>
        <button
          onClick={() => setShowProposalForm(true)}
          className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
        >
          {t.suggestPolicyChange}
        </button>
      </div>

      {loadError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">
          <span>{loadError}</span>
          <button onClick={loadComplianceData} className="font-semibold underline">
            {t.retry}
          </button>
        </div>
      )}

      {showProposalForm && (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.submitProposalTitle}</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.titleRequired}</label>
              <input
                type="text"
                value={newProposal.title}
                onChange={(e) => setNewProposal({ ...newProposal, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                placeholder={t.titlePlaceholder}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.category}</label>
                <select
                  value={newProposal.category}
                  onChange={(e) => setNewProposal({ ...newProposal, category: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                >
                  <option value="General">{t.priorityGeneral}</option>
                  <option value="Academic">{t.categoryAcademic}</option>
                  <option value="Discipline">{t.categoryDiscipline}</option>
                  <option value="Attendance">{t.categoryAttendance}</option>
                  <option value="Examination">{t.categoryExamination}</option>
                  <option value="Facilities">{t.categoryFacilities}</option>
                  <option value="Policy">{t.categoryPolicy}</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Priority</label>
                <select
                  value={newProposal.priority}
                  onChange={(e) => setNewProposal({ ...newProposal, priority: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.descriptionRequired}</label>
              <textarea
                value={newProposal.description}
                onChange={(e) => setNewProposal({ ...newProposal, description: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none resize-none"
                rows={4}
                placeholder={t.descPlaceholderPolicy}
              />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={submitPolicyProposal}
              disabled={submitting}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 transition"
            >
              {submitting ? t.saving : t.submitProposal}
            </button>
            <button
              onClick={() => setShowProposalForm(false)}
              disabled={submitting}
              className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-600 transition"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500 dark:text-slate-400">{t.loadingCompliance}</div>
        </div>
      ) : (
        <>
          {/* Public Metrics */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1">{t.publicMetrics}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">{t.publicMetricsDesc}</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {publicMetrics.map((metric) => (
                <div key={metric.metric_id} className="rounded-xl bg-slate-50 dark:bg-slate-900/50 p-4 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="rounded-full bg-teal-50 dark:bg-teal-900/30 px-2.5 py-0.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                      {metric.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{metric.metric_name}</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white">{metric.value}</p>
                  <p className="text-xs text-slate-400 mt-2">{t.updatedLabel}: {new Date(metric.last_updated).toLocaleDateString(dateLocale)}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Woreda/District Reports */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.woredaReports}</h2>
            <div className="space-y-3">
              {woredaReports.map((report) => (
                <div key={report.report_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-teal-300 dark:hover:border-teal-600 transition">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="rounded-full bg-blue-50 dark:bg-blue-900/30 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300">
                          {report.report_type}
                        </span>
                        {report.academic_year && (
                          <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                            {report.academic_year}
                          </span>
                        )}
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${reportStatusBadge(report.status)}`}>
                          {translateStatus(report.status)}
                        </span>
                        {report.action_required && (
                          <span className="rounded-full bg-rose-50 dark:bg-rose-900/30 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                            Action Required
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-slate-900 dark:text-white text-sm">{report.title}</p>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{report.summary}</p>
                      <p className="text-xs text-slate-400 mt-2">{t.submittedLabel}: {new Date(report.submission_date).toLocaleDateString(dateLocale)}</p>
                    </div>
                    <button
                      onClick={() => setSelectedReport(report)}
                      className="shrink-0 rounded-lg bg-teal-50 dark:bg-teal-900/30 px-3 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition"
                    >
                      {t.viewFile}
                    </button>
                  </div>
                </div>
              ))}
              {woredaReports.length === 0 && (
                <p className="text-sm text-slate-400">{t.noWoredaReports}</p>
              )}
            </div>
          </div>

          {/* Policy Proposals */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.policyProposals}</h2>
            <div className="space-y-3">
              {policyProposals.map((proposal) => (
                <div key={proposal.proposal_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-teal-300 dark:hover:border-teal-600 transition">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="rounded-full bg-purple-50 dark:bg-purple-900/30 px-2.5 py-0.5 text-xs font-medium text-purple-700 dark:text-purple-300">
                          {proposal.category}
                        </span>
                        {proposal.priority && (
                          <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                            {proposal.priority}
                          </span>
                        )}
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${proposalStatusBadge(proposal.status)}`}>
                          {translateStatus(proposal.status)}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-900 dark:text-white text-sm">{proposal.title}</p>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{proposal.description}</p>
                      {proposal.response && (
                        <div className="mt-3 p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-lg border border-emerald-100 dark:border-emerald-800">
                          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">{t.responseLabel}:</p>
                          <p className="text-sm text-emerald-800 dark:text-emerald-200">{proposal.response}</p>
                        </div>
                      )}
                      <p className="text-xs text-slate-400 mt-2">{t.submittedLabel}: {new Date(proposal.submitted_date).toLocaleDateString(dateLocale)}</p>
                    </div>
                  </div>
                </div>
              ))}
              {policyProposals.length === 0 && (
                <p className="text-sm text-slate-400">{t.noPolicyProposals}</p>
              )}
            </div>
          </div>
        </>
      )}

      {/* Report Detail Modal */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setSelectedReport(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="rounded-full bg-blue-50 dark:bg-blue-900/30 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300">
                    {selectedReport.report_type}
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${reportStatusBadge(selectedReport.status)}`}>
                    {translateStatus(selectedReport.status)}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{selectedReport.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedReport.academic_year ? `${selectedReport.academic_year} • ` : ""}
                  {t.submittedLabel}: {new Date(selectedReport.submission_date).toLocaleDateString(dateLocale)}
                </p>
              </div>
              <button
                onClick={() => setSelectedReport(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
                aria-label={t.close}
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <p className="text-slate-700 dark:text-slate-300">{selectedReport.summary}</p>
              {selectedReport.findings && selectedReport.findings.length > 0 && (
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white mb-2">Key Findings & Highlights</p>
                  <ul className="space-y-1.5 list-disc pl-5 text-slate-600 dark:text-slate-300">
                    {selectedReport.findings.map((finding, idx) => (
                      <li key={idx}>{finding}</li>
                    ))}
                  </ul>
                </div>
              )}
              {selectedReport.action_required && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                  Follow-up action required by school leadership / Woreda review.
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              {selectedReport.file_url && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadAuthenticatedFile(
                        selectedReport.file_url as string,
                        `report-${selectedReport.report_id}.pdf`
                      );
                    } catch {
                      toast.error("Failed to download report. Please try again.");
                    }
                  }}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
                >
                  {t.download}
                </button>
              )}
              <button
                onClick={() => setSelectedReport(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
