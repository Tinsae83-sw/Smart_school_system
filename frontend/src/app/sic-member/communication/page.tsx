"use client";

import { useEffect, useState } from "react";
import { sicFetch } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { sicMemberTranslations } from "@/translations/sic-member";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type Recommendation = {
  recommendation_id: number;
  title: string;
  description: string;
  category: string;
  priority: string;
  submitted_by: number;
  submitted_to: number;
  status: string;
  submitted_at: string;
};

type Announcement = {
  announcement_id: number;
  title: string;
  content: string;
  announcement_type: string;
  target_audience: string;
  created_by: number;
  status: string;
  publish_date: string;
};

export default function CommunicationPage() {
  const { language } = useLanguage();
  const t = sicMemberTranslations[language === "am" ? "am" : "en"];
  const c = t.communication;
  const [activeTab, setActiveTab] = useState<"recommendations" | "announcements">("recommendations");
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showRecForm, setShowRecForm] = useState(false);
  const [showAnnForm, setShowAnnForm] = useState(false);
  
  const [newRecommendation, setNewRecommendation] = useState({
    title: "",
    description: "",
    category: "ACADEMIC",
    priority: "MEDIUM"
  });

  const [newAnnouncement, setNewAnnouncement] = useState({
    title: "",
    content: "",
    announcement_type: "GENERAL",
    target_audience: "ALL"
  });
  const [recErrors, setRecErrors] = useState<Record<string, string>>({});
  const [annErrors, setAnnErrors] = useState<Record<string, string>>({});

  async function fetchData() {
    setLoading(true);
    try {
      const [recRes, annRes] = await Promise.all([
        sicFetch(`/recommendations`),
        sicFetch(`/announcements`)
      ]);

      if (recRes.ok) {
        const data = await recRes.json();
        setRecommendations(data);
      }

      if (annRes.ok) {
        const data = await annRes.json();
        setAnnouncements(data);
      }
    } catch (error) {
      console.error("Error fetching communication data:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  async function submitRecommendation(e: React.FormEvent) {
    e.preventDefault();
    const rules: ValidationRules = {
      title: [v.required("Title"), v.maxLength(200, "Title")],
      description: [v.required("Description"), v.maxLength(2000, "Description")],
      category: [v.enum(["ACADEMIC", "INFRASTRUCTURE", "FINANCIAL", "STAFF", "POLICY", "OTHER"], "Category")],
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
        setShowRecForm(false);
        setRecErrors({});
        setNewRecommendation({
          title: "",
          description: "",
          category: "ACADEMIC",
          priority: "MEDIUM"
        });
        fetchData();
      }
    } catch (error) {
      console.error("Error submitting recommendation:", error);
    }
  }

  async function postAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    const rules: ValidationRules = {
      title: [v.required("Title"), v.maxLength(200, "Title")],
      content: [v.required("Content"), v.maxLength(2000, "Content")],
      announcement_type: [v.enum(["GENERAL", "URGENT", "EVENT", "POLICY"], "Type")],
      target_audience: [v.enum(["ALL", "STAFF", "STUDENTS", "PARENTS"], "Target audience")],
    };
    const { isValid, errors } = validateForm(newAnnouncement, rules);
    if (!isValid) {
      setAnnErrors(errors);
      return;
    }
    setAnnErrors({});
    try {
      const res = await sicFetch(`/announcements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newAnnouncement)
      });
      if (res.ok) {
        setShowAnnForm(false);
        setAnnErrors({});
        setNewAnnouncement({
          title: "",
          content: "",
          announcement_type: "GENERAL",
          target_audience: "ALL"
        });
        fetchData();
      }
    } catch (error) {
      console.error("Error posting announcement:", error);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-500 dark:text-slate-400">{c.loading}</div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.nav.communication}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">{c.subtitle}</p>
      </div>

      {/* Tab Navigation */}
      <div className="mb-6 border-b border-slate-200 dark:border-slate-700">
        <nav className="flex gap-6">
          <button
            onClick={() => setActiveTab("recommendations")}
            className={`pb-3 text-sm font-medium transition-colors ${
              activeTab === "recommendations"
                ? "text-rose-600 dark:text-rose-400 border-b-2 border-rose-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {c.tabRecommendations}
          </button>
          <button
            onClick={() => setActiveTab("announcements")}
            className={`pb-3 text-sm font-medium transition-colors ${
              activeTab === "announcements"
                ? "text-rose-600 dark:text-rose-400 border-b-2 border-rose-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {c.tabAnnouncements}
          </button>
        </nav>
      </div>

      {/* Recommendations Tab */}
      {activeTab === "recommendations" && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{c.myRecommendations}</h2>
              <button
                onClick={() => setShowRecForm(!showRecForm)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition"
              >
                {c.submitRecommendation}
              </button>
            </div>

            {showRecForm && (
              <form onSubmit={submitRecommendation} className="mb-6 rounded-xl bg-rose-50 dark:bg-rose-900/30 p-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{c.submitNewRecommendation}</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.title}</label>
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
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.description}</label>
                    <textarea
                      value={newRecommendation.description}
                      onChange={(e) => setNewRecommendation(prev => ({ ...prev, description: e.target.value }))}
                      rows={4}
                      placeholder={c.descriptionPlaceholder}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${recErrors.description ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                      required
                    />
                    {recErrors.description && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{recErrors.description}</p>}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.category}</label>
                      <select
                        value={newRecommendation.category}
                        onChange={(e) => setNewRecommendation(prev => ({ ...prev, category: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-slate-700 dark:text-white"
                      >
                        <option value="ACADEMIC">{t.common.categoryNames.ACADEMIC}</option>
                        <option value="INFRASTRUCTURE">{t.common.categoryNames.INFRASTRUCTURE}</option>
                        <option value="FINANCIAL">{t.common.categoryNames.FINANCIAL}</option>
                        <option value="STAFF">{t.common.categoryNames.STAFF}</option>
                        <option value="POLICY">{t.common.categoryNames.POLICY}</option>
                        <option value="OTHER">{t.common.categoryNames.OTHER}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.priority}</label>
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
                      {t.common.submit}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRecForm(false)}
                      className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {recommendations.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-slate-500">{c.noRecommendations}</p>
            ) : (
              <div className="space-y-3">
                {recommendations.map((rec) => (
                  <div key={rec.recommendation_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white text-sm">{rec.title}</p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{(t.common.categoryNames as Record<string, string>)[String(rec.category).toUpperCase()] || rec.category}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                          rec.priority === 'HIGH' ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' :
                          rec.priority === 'MEDIUM' ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' :
                          'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                        }`}>
                          {(t.common.priorityNames as Record<string, string>)[String(rec.priority).toUpperCase()] || rec.priority}
                        </span>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                          rec.status === 'APPROVED' ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
                          rec.status === 'REJECTED' ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' :
                          'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                        }`}>
                          {(t.common.statusNames as Record<string, string>)[String(rec.status).toUpperCase()] || rec.status}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mb-2">{rec.description}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{c.submittedAt.replace("{date}", new Date(rec.submitted_at).toLocaleString())}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Announcements Tab */}
      {activeTab === "announcements" && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{c.schoolAnnouncements}</h2>
              <button
                onClick={() => setShowAnnForm(!showAnnForm)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition"
              >
                {c.postAnnouncement}
              </button>
            </div>

            {showAnnForm && (
              <form onSubmit={postAnnouncement} className="mb-6 rounded-xl bg-rose-50 dark:bg-rose-900/30 p-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{c.postNewAnnouncement}</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.title}</label>
                    <input
                      type="text"
                      value={newAnnouncement.title}
                      onChange={(e) => setNewAnnouncement(prev => ({ ...prev, title: e.target.value }))}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${annErrors.title ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                      required
                    />
                    {annErrors.title && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{annErrors.title}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{c.announcementContent}</label>
                    <textarea
                      value={newAnnouncement.content}
                      onChange={(e) => setNewAnnouncement(prev => ({ ...prev, content: e.target.value }))}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${annErrors.content ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                      rows={4}
                      placeholder={c.announcementContentPlaceholder}
                      required
                    />
                    {annErrors.content && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{annErrors.content}</p>}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{c.type}</label>
                      <select
                        value={newAnnouncement.announcement_type}
                        onChange={(e) => setNewAnnouncement(prev => ({ ...prev, announcement_type: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-slate-700 dark:text-white"
                      >
                        <option value="GENERAL">{c.typeNames.GENERAL}</option>
                        <option value="URGENT">{c.typeNames.URGENT}</option>
                        <option value="EVENT">{c.typeNames.EVENT}</option>
                        <option value="POLICY">{c.typeNames.POLICY}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{c.targetAudience}</label>
                      <select
                        value={newAnnouncement.target_audience}
                        onChange={(e) => setNewAnnouncement(prev => ({ ...prev, target_audience: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-slate-700 dark:text-white"
                      >
                        <option value="ALL">{c.audienceNames.ALL}</option>
                        <option value="STAFF">{c.audienceNames.STAFF}</option>
                        <option value="STUDENTS">{c.audienceNames.STUDENTS}</option>
                        <option value="PARENTS">{c.audienceNames.PARENTS}</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition">
                      {c.post}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAnnForm(false)}
                      className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {announcements.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-slate-500">{c.noAnnouncements}</p>
            ) : (
              <div className="space-y-3">
                {announcements.map((ann) => (
                  <div key={ann.announcement_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white text-sm">{ann.title}</p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{(c.typeNames as Record<string, string>)[String(ann.announcement_type).toUpperCase()] || ann.announcement_type}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        ann.announcement_type === 'URGENT' ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' :
                        'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}>
                        {(c.audienceNames as Record<string, string>)[String(ann.target_audience).toUpperCase()] || ann.target_audience}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mb-2">{ann.content}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{c.publishedAt.replace("{date}", new Date(ann.publish_date).toLocaleString())}</p>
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
