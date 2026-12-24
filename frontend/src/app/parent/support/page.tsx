"use client";

import { useEffect, useState } from "react";
import { useParent } from "../ParentContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { parentTranslations } from "@/translations/parent";

type SupportTab = "grievance" | "feedback" | "support";

const GRIEVANCE_CATEGORIES = ["ACADEMIC", "DISCIPLINARY", "ADMINISTRATIVE", "SAFETY"];
const FEEDBACK_CATEGORIES = ["GENERAL", "ACADEMIC", "FACILITIES", "STAFF", "FINANCIAL"];
const SUPPORT_CATEGORIES = ["ACCOUNT_ACCESS", "TECHNICAL_ISSUE", "FEES_PAYMENTS", "OTHER"];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];

interface GrievanceItem {
  grievance_id: number;
  reference_number?: string;
  category?: string;
  subject: string;
  priority?: string;
  status?: string;
  submitted_at?: string;
  resolution?: string | null;
}

interface SubmissionResult {
  reference_number?: string;
  grievance_id?: number;
  feedback_id?: number;
  request_id?: number;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function statusClass(status?: string) {
  switch (status) {
    case "RESOLVED":
    case "CLOSED":
      return "bg-emerald-100 text-emerald-700 border-emerald-200";
    case "UNDER_REVIEW":
    case "IN_PROGRESS":
      return "bg-blue-100 text-blue-700 border-blue-200";
    case "ESCALATED":
      return "bg-amber-100 text-amber-700 border-amber-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export default function ParentSupportPage() {
  const { authFetch, selectedChildId, selectedChild } = useParent();
  const { language } = useLanguage();
  const t = parentTranslations[language === "am" ? "am" : "en"];
  const s = t.support;

  const [activeTab, setActiveTab] = useState<SupportTab>("grievance");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [grievances, setGrievances] = useState<GrievanceItem[]>([]);
  const [grievancesLoading, setGrievancesLoading] = useState(true);

  const [grievanceForm, setGrievanceForm] = useState({
    category: "ACADEMIC",
    subject: "",
    description: "",
    priority: "MEDIUM",
  });
  const [feedbackForm, setFeedbackForm] = useState({
    category: "GENERAL",
    subject: "",
    description: "",
  });
  const [supportForm, setSupportForm] = useState({
    category: "TECHNICAL_ISSUE",
    subject: "",
    description: "",
    priority: "MEDIUM",
  });

  useEffect(() => {
    loadGrievances();
  }, []);

  async function loadGrievances() {
    try {
      const data = await authFetch("/api/parent/grievances");
      setGrievances(data?.grievances || []);
    } catch {
      setGrievances([]);
    } finally {
      setGrievancesLoading(false);
    }
  }

  function resetActiveForm() {
    if (activeTab === "grievance") {
      setGrievanceForm((form) => ({ ...form, subject: "", description: "" }));
    } else if (activeTab === "feedback") {
      setFeedbackForm((form) => ({ ...form, subject: "", description: "" }));
    } else {
      setSupportForm((form) => ({ ...form, subject: "", description: "" }));
    }
  }

  async function submitRequest() {
    setMessage(null);
    const subject = activeTab === "grievance"
      ? grievanceForm.subject
      : activeTab === "feedback"
      ? feedbackForm.subject
      : supportForm.subject;
    const description = activeTab === "grievance"
      ? grievanceForm.description
      : activeTab === "feedback"
      ? feedbackForm.description
      : supportForm.description;

    if (!subject.trim() || !description.trim()) {
      setMessage({ type: "error", text: s.requiredFields });
      return;
    }

    setSubmitting(true);
    try {
      let result: SubmissionResult;
      if (activeTab === "grievance") {
        result = await authFetch("/api/parent/grievances", {
          method: "POST",
          body: JSON.stringify({
            ...grievanceForm,
            student_id: selectedChildId || undefined,
          }),
        });
      } else if (activeTab === "feedback") {
        result = await authFetch("/api/parent/feedback", {
          method: "POST",
          body: JSON.stringify({
            ...feedbackForm,
            student_id: selectedChildId || undefined,
          }),
        });
      } else {
        result = await authFetch("/api/parent/support/help-request", {
          method: "POST",
          body: JSON.stringify(supportForm),
        });
      }

      const reference = result?.reference_number || result?.grievance_id || result?.feedback_id || result?.request_id;
      setMessage({
        type: "success",
        text: reference ? `${s.submittedSuccess} ${reference}` : s.submittedSuccess,
      });
      resetActiveForm();
      await loadGrievances();
    } catch (error) {
      setMessage({ type: "error", text: errorMessage(error, s.submitFailed) });
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass = "w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500";
  const labelClass = "block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{s.title}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {selectedChild ? `${selectedChild.full_name} · ${selectedChild.class_name}` : s.subtitle}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="flex border-b border-slate-200 dark:border-slate-700">
              {(["grievance", "feedback", "support"] as SupportTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    setMessage(null);
                  }}
                  className={`flex-1 px-4 py-3 text-sm font-semibold transition ${
                    activeTab === tab
                      ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 border-b-2 border-teal-600"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700"
                  }`}
                >
                  {tab === "grievance" ? s.grievanceTab : tab === "feedback" ? s.feedbackTab : s.supportTab}
                </button>
              ))}
            </div>

            <div className="p-6 space-y-4">
              {message && (
                <div className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                  message.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/20 dark:border-emerald-800 dark:text-emerald-300"
                    : "bg-red-50 border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300"
                }`}>
                  {message.text}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className={labelClass}>{s.category}</label>
                  <select
                    className={inputClass}
                    value={activeTab === "grievance" ? grievanceForm.category : activeTab === "feedback" ? feedbackForm.category : supportForm.category}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (activeTab === "grievance") setGrievanceForm((form) => ({ ...form, category: value }));
                      if (activeTab === "feedback") setFeedbackForm((form) => ({ ...form, category: value }));
                      if (activeTab === "support") setSupportForm((form) => ({ ...form, category: value }));
                    }}
                  >
                    {(activeTab === "grievance" ? GRIEVANCE_CATEGORIES : activeTab === "feedback" ? FEEDBACK_CATEGORIES : SUPPORT_CATEGORIES).map((category) => (
                      <option key={category} value={category}>{category.replace(/_/g, " ")}</option>
                    ))}
                  </select>
                </div>

                {(activeTab === "grievance" || activeTab === "support") && (
                  <div>
                    <label className={labelClass}>{s.priority}</label>
                    <select
                      className={inputClass}
                      value={activeTab === "grievance" ? grievanceForm.priority : supportForm.priority}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (activeTab === "grievance") setGrievanceForm((form) => ({ ...form, priority: value }));
                        if (activeTab === "support") setSupportForm((form) => ({ ...form, priority: value }));
                      }}
                    >
                      {PRIORITIES.map((priority) => (
                        <option key={priority} value={priority}>{priority}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className={labelClass}>{s.subject}</label>
                <input
                  className={inputClass}
                  value={activeTab === "grievance" ? grievanceForm.subject : activeTab === "feedback" ? feedbackForm.subject : supportForm.subject}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (activeTab === "grievance") setGrievanceForm((form) => ({ ...form, subject: value }));
                    if (activeTab === "feedback") setFeedbackForm((form) => ({ ...form, subject: value }));
                    if (activeTab === "support") setSupportForm((form) => ({ ...form, subject: value }));
                  }}
                  placeholder={s.subjectPlaceholder}
                  maxLength={200}
                />
              </div>

              <div>
                <label className={labelClass}>{s.description}</label>
                <textarea
                  className={`${inputClass} min-h-36 resize-y`}
                  value={activeTab === "grievance" ? grievanceForm.description : activeTab === "feedback" ? feedbackForm.description : supportForm.description}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (activeTab === "grievance") setGrievanceForm((form) => ({ ...form, description: value }));
                    if (activeTab === "feedback") setFeedbackForm((form) => ({ ...form, description: value }));
                    if (activeTab === "support") setSupportForm((form) => ({ ...form, description: value }));
                  }}
                  placeholder={s.descriptionPlaceholder}
                  maxLength={5000}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeTab === "grievance" ? s.grievanceHint : activeTab === "feedback" ? s.feedbackHint : s.supportHint}
                </p>
                <button
                  type="button"
                  onClick={submitRequest}
                  disabled={submitting}
                  className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60 transition"
                >
                  {submitting ? s.submitting : s.submit}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-6">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{s.grievanceStatus}</h2>
            {grievancesLoading ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">{s.loading}</p>
            ) : grievances.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">{s.noGrievances}</p>
            ) : (
              <div className="space-y-3">
                {grievances.slice(0, 8).map((grievance) => (
                  <div key={grievance.grievance_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{grievance.subject}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {grievance.reference_number} · {formatDate(grievance.submitted_at)}
                        </p>
                      </div>
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClass(grievance.status)}`}>
                        {grievance.status}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{grievance.category}</span>
                      <span>·</span>
                      <span>{grievance.priority}</span>
                    </div>
                    {grievance.resolution && (
                      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{grievance.resolution}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-3">{s.needHelp}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">{s.supportContactHint}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
