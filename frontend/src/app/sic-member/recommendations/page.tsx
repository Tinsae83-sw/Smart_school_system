"use client";

import { useEffect, useState } from "react";
import { sicFetch } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { sicMemberTranslations } from "@/translations/sic-member";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type RecommendationItem = {
  recommendation_id: number;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  submitted_at: string;
};

export default function RecommendationsPage() {
  const { language } = useLanguage();
  const t = sicMemberTranslations[language === "am" ? "am" : "en"];
  const r = t.recommendations;
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);

  const [newRecommendation, setNewRecommendation] = useState({
    title: "",
    description: "",
    category: "ACADEMIC",
    priority: "MEDIUM"
  });
  const [recErrors, setRecErrors] = useState<Record<string, string>>({});

  async function fetchRecommendations() {
    setLoading(true);
    try {
      const res = await sicFetch(`/recommendations`);
      if (res.ok) {
        const data = await res.json();
        setRecommendations(data);
      }
    } catch (error) {
      console.error("Error fetching recommendations:", error);
      setStatusMessage(r.loadError);
      setStatusIsError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchRecommendations();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const rules: ValidationRules = {
      title: [v.required("Title"), v.maxLength(200, "Title")],
      description: [v.required("Description"), v.maxLength(2000, "Description")],
      category: [v.enum(["ACADEMIC", "INFRASTRUCTURE", "FINANCIAL", "POLICY", "COMMUNITY"], "Category")],
      priority: [v.enum(["LOW", "MEDIUM", "HIGH"], "Priority")],
    };
    const { isValid, errors } = validateForm(newRecommendation, rules);
    if (!isValid) {
      setRecErrors(errors);
      return;
    }
    setRecErrors({});
    try {
      const res = await sicFetch(`/recommendations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newRecommendation)
      });

      if (res.ok) {
        setShowForm(false);
        setRecErrors({});
        setNewRecommendation({
          title: "",
          description: "",
          category: "ACADEMIC",
          priority: "MEDIUM"
        });
        setStatusMessage(r.successMessage);
        setStatusIsError(false);
        fetchRecommendations();
        setTimeout(() => setStatusMessage(null), 3000);
      } else {
        setStatusMessage(r.submitFail);
        setStatusIsError(true);
      }
    } catch (error) {
      console.error("Error submitting recommendation:", error);
      setStatusMessage(r.submitError);
      setStatusIsError(true);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-500 dark:text-slate-400">{r.loading}</div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.nav.recommendations}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">{r.subtitle}</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition"
        >
          {showForm ? t.common.cancel : r.newRecommendation}
        </button>
      </div>

      {statusMessage && (
        <div className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
          !statusIsError
            ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300"
            : "border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300"
        }`}>
          {statusMessage}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="mb-8 rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{r.submitNewRecommendation}</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.title}</label>
              <input
                type="text"
                value={newRecommendation.title}
                onChange={(e) => setNewRecommendation(prev => ({ ...prev, title: e.target.value }))}
                className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${recErrors.title ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                required
              />
              {recErrors.title && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{recErrors.title}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.description}</label>
              <textarea
                value={newRecommendation.description}
                onChange={(e) => setNewRecommendation(prev => ({ ...prev, description: e.target.value }))}
                className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${recErrors.description ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                rows={4}
                required
              />
              {recErrors.description && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{recErrors.description}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.category}</label>
                <select
                  value={newRecommendation.category}
                  onChange={(e) => setNewRecommendation(prev => ({ ...prev, category: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-slate-700 dark:text-white"
                >
                  <option value="ACADEMIC">{t.common.categoryNames.ACADEMIC}</option>
                  <option value="INFRASTRUCTURE">{t.common.categoryNames.INFRASTRUCTURE}</option>
                  <option value="FINANCIAL">{t.common.categoryNames.FINANCIAL}</option>
                  <option value="POLICY">{t.common.categoryNames.POLICY}</option>
                  <option value="COMMUNITY">{t.common.categoryNames.COMMUNITY}</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.priority}</label>
                <select
                  value={newRecommendation.priority}
                  onChange={(e) => setNewRecommendation(prev => ({ ...prev, priority: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-slate-700 dark:text-white"
                >
                  <option value="LOW">{t.common.priorityNames.LOW}</option>
                  <option value="MEDIUM">{t.common.priorityNames.MEDIUM}</option>
                  <option value="HIGH">{t.common.priorityNames.HIGH}</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition">
                {r.submitRecommendation}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                {t.common.cancel}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {recommendations.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-8 shadow-sm border border-slate-200 dark:border-slate-700 text-center">
            <svg className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h3 className="text-lg font-medium text-slate-900 dark:text-white mb-2">{r.noRecommendationsTitle}</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">{r.noRecommendationsMessage}</p>
          </div>
        ) : (
          recommendations.map((rec) => (
            <div key={rec.recommendation_id} className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
              <div className="flex items-start justify-between gap-4 mb-3">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{rec.title}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{(t.common.categoryNames as Record<string, string>)[String(rec.category).toUpperCase()] || rec.category}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                    rec.priority === 'HIGH' ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' :
                    rec.priority === 'MEDIUM' ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' :
                    'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                  }`}>
                    {(t.common.priorityNames as Record<string, string>)[String(rec.priority).toUpperCase()] || rec.priority}
                  </span>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                    rec.status === 'APPROVED' ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
                    rec.status === 'PENDING' ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' :
                    rec.status === 'REJECTED' ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' :
                    'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                  }`}>
                    {(t.common.statusNames as Record<string, string>)[String(rec.status).toUpperCase()] || rec.status}
                  </span>
                </div>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 mb-3">{rec.description}</p>
              <p className="text-xs text-slate-400 dark:text-slate-500">{r.submittedAt.replace("{date}", new Date(rec.submitted_at).toLocaleString())}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
