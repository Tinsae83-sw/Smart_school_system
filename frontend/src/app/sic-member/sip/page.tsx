"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { sicFetch } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { sicMemberTranslations } from "@/translations/sic-member";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type SIPItem = {
  sip_id: number;
  plan_name: string;
  academic_year: string;
  status: string;
  goals: any;
  action_items: any;
  created_at: string;
  updated_at: string;
};

type ProgressItem = {
  progress_id: number;
  sip_id: number;
  action_item_id: string;
  progress_percentage: number;
  status: string;
  notes?: string;
  updated_at: string;
};

type FeedbackItem = {
  feedback_id: number;
  sip_id: number;
  submitted_by: number;
  feedback: string;
  submitted_at: string;
};

export default function SIPManagementPage() {
  const { language } = useLanguage();
  const t = sicMemberTranslations[language === "am" ? "am" : "en"];
  const s = t.sip;
  const [sip, setSip] = useState<SIPItem | null>(null);
  const [progressItems, setProgressItems] = useState<ProgressItem[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showFeedbackForm, setShowFeedbackForm] = useState(false);
  const [showAmendmentForm, setShowAmendmentForm] = useState(false);
  
  const [newFeedback, setNewFeedback] = useState({
    sip_id: 0,
    feedback: ""
  });

  const [newAmendment, setNewAmendment] = useState({
    sip_id: 0,
    amendment_title: "",
    amendment_description: "",
    priority: "MEDIUM"
  });
  const [feedbackErrors, setFeedbackErrors] = useState<Record<string, string>>({});
  const [amendmentErrors, setAmendmentErrors] = useState<Record<string, string>>({});

  async function fetchSIP() {
    setLoading(true);
    try {
      const [sipRes, progressRes, feedbackRes] = await Promise.all([
        sicFetch(`/sip/current`),
        sicFetch(`/sip/progress`),
        sicFetch(`/sip/feedback`)
      ]);

      if (sipRes.ok) {
        const sipData = await sipRes.json();
        setSip(sipData);
        if (sipData.sip_id) {
          setNewFeedback(prev => ({ ...prev, sip_id: sipData.sip_id }));
          setNewAmendment(prev => ({ ...prev, sip_id: sipData.sip_id }));
        }
      }

      if (progressRes.ok) {
        const progressData = await progressRes.json();
        setProgressItems(progressData.progress_items || []);
      }

      if (feedbackRes.ok) {
        const feedbackData = await feedbackRes.json();
        setFeedback(feedbackData);
      }
    } catch (error) {
      console.error("Error fetching SIP data:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSIP();
  }, []);

  async function submitFeedback(e: React.FormEvent) {
    e.preventDefault();
    const rules: ValidationRules = {
      sip_id: [
        (value) => (typeof value === "number" && value > 0 ? null : "No active SIP found."),
      ],
      feedback: [v.required("Feedback"), v.maxLength(2000, "Feedback")],
    };
    const { isValid, errors } = validateForm(newFeedback, rules);
    if (!isValid) {
      setFeedbackErrors(errors);
      return;
    }
    setFeedbackErrors({});
    try {
      const res = await sicFetch(`/sip/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newFeedback)
      });
      if (res.ok) {
        setShowFeedbackForm(false);
        setFeedbackErrors({});
        setNewFeedback(prev => ({ ...prev, feedback: "" }));
        fetchSIP();
      }
    } catch (error) {
      console.error("Error submitting feedback:", error);
    }
  }

  async function proposeAmendment(e: React.FormEvent) {
    e.preventDefault();
    const rules: ValidationRules = {
      sip_id: [
        (value) => (typeof value === "number" && value > 0 ? null : "No active SIP found."),
      ],
      amendment_title: [v.required("Title"), v.maxLength(200, "Title")],
      amendment_description: [v.required("Description"), v.maxLength(2000, "Description")],
      priority: [v.enum(["LOW", "MEDIUM", "HIGH"], "Priority")],
    };
    const { isValid, errors } = validateForm(newAmendment, rules);
    if (!isValid) {
      setAmendmentErrors(errors);
      return;
    }
    setAmendmentErrors({});
    try {
      const res = await sicFetch(`/sip/amendments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newAmendment)
      });
      if (res.ok) {
        setShowAmendmentForm(false);
        setAmendmentErrors({});
        setNewAmendment({
          sip_id: sip?.sip_id || 0,
          amendment_title: "",
          amendment_description: "",
          priority: "MEDIUM"
        });
        alert(s.amendmentSuccess);
      }
    } catch (error) {
      console.error("Error proposing amendment:", error);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-500 dark:text-slate-400">{s.loading}</div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{s.title}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">{s.subtitle}</p>
      </div>

      {!sip ? (
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-8 shadow-sm border border-slate-200 dark:border-slate-700 text-center">
          <svg className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
          </svg>
          <h3 className="text-lg font-medium text-slate-900 dark:text-white mb-2">{s.noActiveSipTitle}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">{s.noActiveSipMessage}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* SIP Overview */}
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{sip.plan_name}</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t.common.academicYear}: {sip.academic_year}</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t.common.lastUpdated}: {new Date(sip.updated_at).toLocaleDateString()}</p>
              </div>
              <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ${
                sip.status === 'APPROVED' ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
                sip.status === 'IN_PROGRESS' ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300' :
                'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
              }`}>
                {(t.common.statusNames as Record<string, string>)[String(sip.status).toUpperCase()] || sip.status}
              </span>
            </div>

            {/* Goals Summary */}
            {sip.goals && Array.isArray(sip.goals) && sip.goals.length > 0 && (
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{s.goals}</h3>
                <div className="space-y-2">
                  {sip.goals.map((goal: any, index: number) => {
                    const goalText = typeof goal === 'object'
                      ? (goal.description || goal.goal || goal.target || JSON.stringify(goal))
                      : goal;
                    return (
                      <div key={index} className="rounded-lg bg-slate-50 dark:bg-slate-700/50 p-3">
                        <p className="text-sm text-slate-700 dark:text-slate-300">{goalText}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Progress Tracking */}
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{s.progressTracking}</h2>
              <button
                onClick={() => setShowAmendmentForm(!showAmendmentForm)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition"
              >
                {s.proposeAmendment}
              </button>
            </div>

            {showAmendmentForm && (
              <form onSubmit={proposeAmendment} className="mb-6 rounded-xl bg-rose-50 dark:bg-rose-900/30 p-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{s.proposeSipAmendment}</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.title}</label>
                    <input
                      type="text"
                      value={newAmendment.amendment_title}
                      onChange={(e) => setNewAmendment(prev => ({ ...prev, amendment_title: e.target.value }))}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${amendmentErrors.amendment_title ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                      required
                    />
                    {amendmentErrors.amendment_title && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{amendmentErrors.amendment_title}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.description}</label>
                    <textarea
                      value={newAmendment.amendment_description}
                      onChange={(e) => setNewAmendment(prev => ({ ...prev, amendment_description: e.target.value }))}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${amendmentErrors.amendment_description ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                      rows={3}
                      required
                    />
                    {amendmentErrors.amendment_description && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{amendmentErrors.amendment_description}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.priority}</label>
                    <select
                      value={newAmendment.priority}
                      onChange={(e) => setNewAmendment(prev => ({ ...prev, priority: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-slate-700 dark:text-white"
                    >
                      <option value="LOW">{t.common.priorityNames.LOW}</option>
                      <option value="MEDIUM">{t.common.priorityNames.MEDIUM}</option>
                      <option value="HIGH">{t.common.priorityNames.HIGH}</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition">
                      {s.submitProposal}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAmendmentForm(false)}
                      className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {progressItems.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-slate-500">{s.noProgressItems}</p>
            ) : (
              <div className="space-y-3">
                {progressItems.map((item) => {
                  // Find the corresponding action item from SIP
                  const actionItem = sip?.action_items && Array.isArray(sip.action_items)
                    ? sip.action_items.find((ai: any) => ai.id === parseInt(item.action_item_id) || ai.id === item.action_item_id)
                    : null;
                  const itemDescription = actionItem?.item || actionItem?.description || s.actionItemFallback.replace("{id}", String(item.action_item_id));
                  const itemDeadline = actionItem?.deadline || null;

                  return (
                    <div key={item.progress_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <p className="font-medium text-slate-900 dark:text-white text-sm">{itemDescription}</p>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                          item.status === 'COMPLETED' ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
                          item.status === 'ON_TRACK' ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300' :
                          item.status === 'DELAYED' ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' :
                          'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                        }`}>
                          {(t.common.statusNames as Record<string, string>)[String(item.status).toUpperCase()] || item.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="flex-1 h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                          <div className="h-full bg-rose-500 rounded-full" style={{ width: `${item.progress_percentage}%` }} />
                        </div>
                        <span className="text-xs text-slate-600 dark:text-slate-400">{item.progress_percentage}%</span>
                      </div>
                      {itemDeadline && (
                        <p className="text-xs text-slate-400 dark:text-slate-500">{t.common.target}: {new Date(itemDeadline).toLocaleDateString()}</p>
                      )}
                      {item.notes && (
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t.common.notes}: {item.notes}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Feedback Section */}
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{s.sicFeedback}</h2>
              <button
                onClick={() => setShowFeedbackForm(!showFeedbackForm)}
                className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                {s.submitFeedback}
              </button>
            </div>

            {showFeedbackForm && (
              <form onSubmit={submitFeedback} className="mb-6 rounded-xl bg-slate-50 dark:bg-slate-700/50 p-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{s.submitSipFeedback}</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{s.yourFeedback}</label>
                    <textarea
                      value={newFeedback.feedback}
                      onChange={(e) => setNewFeedback(prev => ({ ...prev, feedback: e.target.value }))}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${feedbackErrors.feedback ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                      rows={4}
                      placeholder={s.feedbackPlaceholder}
                      required
                    />
                    {feedbackErrors.feedback && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{feedbackErrors.feedback}</p>}
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition">
                      {t.common.submit}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFeedbackForm(false)}
                      className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {feedback.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-slate-500">{s.noFeedback}</p>
            ) : (
              <div className="space-y-3">
                {feedback.map((item) => (
                  <div key={item.feedback_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                    <p className="text-sm text-slate-700 dark:text-slate-300">{item.feedback}</p>
                    <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">{s.submittedAt.replace("{date}", new Date(item.submitted_at).toLocaleString())}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
