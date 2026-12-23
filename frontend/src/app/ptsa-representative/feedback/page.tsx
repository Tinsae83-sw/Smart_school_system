"use client";

import { useCallback, useEffect, useState } from "react";
import { ptsaFetch } from "@/lib/api";
import { toast } from "@/components/Toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type FeedbackItem = {
  feedback_id: number;
  recipient: string;
  recipient_role: string;
  subject: string;
  message: string;
  category: string;
  status: string;
  submitted_date: string;
  response?: string | null;
};

type Announcement = {
  announcement_id: number;
  title: string;
  message: string;
  created_by: string;
  created_at: string;
  target_audience: string;
  can_manage?: boolean;
};

export default function FeedbackPage() {
  const { language } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showFeedbackForm, setShowFeedbackForm] = useState(false);
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [editingFeedbackId, setEditingFeedbackId] = useState<number | null>(null);
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<number | null>(null);
  const [savingFeedback, setSavingFeedback] = useState(false);
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ type: "feedback" | "announcement"; id: number } | null>(null);

  const [newFeedback, setNewFeedback] = useState({
    recipient: "principal",
    recipient_role: "Principal",
    subject: "",
    message: "",
    category: "General",
  });

  const [newAnnouncement, setNewAnnouncement] = useState({
    title: "",
    message: "",
    target_audience: "ALL",
  });
  const [feedbackErrors, setFeedbackErrors] = useState<Record<string, string>>({});
  const [announcementErrors, setAnnouncementErrors] = useState<Record<string, string>>({});

  const loadCommunicationData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [feedbackRes, announcementsRes] = await Promise.all([
        ptsaFetch("/feedback-items"),
        ptsaFetch("/ptsa-announcements"),
      ]);

      if (!feedbackRes.ok || !announcementsRes.ok) {
        setLoadError("Unable to load some communication records.");
      }

      if (feedbackRes.ok) setFeedback(await feedbackRes.json());
      if (announcementsRes.ok) {
        const list = await announcementsRes.json();
        setAnnouncements(Array.isArray(list) ? list.filter((a: Announcement & { source?: string }) => !a.source || a.source === "PTSA") : []);
      }
    } catch (error) {
      console.error("Error loading communication data:", error);
      setLoadError("Failed to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCommunicationData();
  }, [loadCommunicationData]);

  function openFeedbackForm(item?: FeedbackItem) {
    if (item) {
      setEditingFeedbackId(item.feedback_id);
      setNewFeedback({
        recipient: item.recipient || "principal",
        recipient_role: item.recipient_role || "Principal",
        subject: item.subject,
        message: item.message,
        category: item.category || "General",
      });
    } else {
      setEditingFeedbackId(null);
      setNewFeedback({ recipient: "principal", recipient_role: "Principal", subject: "", message: "", category: "General" });
    }
    setShowFeedbackForm(true);
  }

  function closeFeedbackForm() {
    setShowFeedbackForm(false);
    setEditingFeedbackId(null);
    setFeedbackErrors({});
    setNewFeedback({ recipient: "principal", recipient_role: "Principal", subject: "", message: "", category: "General" });
  }

  async function submitFeedback() {
    const rules: ValidationRules = {
      recipient: [v.enum(["principal", "vp_academic", "vp_admin"], "Recipient")],
      recipient_role: [v.required("Recipient role")],
      subject: [v.required("Subject"), v.maxLength(200, "Subject")],
      message: [v.required("Message"), v.maxLength(2000, "Message")],
      category: [v.enum(["General", "Academic", "Financial", "Facility", "Policy"], "Category")],
    };
    const { isValid, errors } = validateForm(newFeedback, rules);
    if (!isValid) {
      setFeedbackErrors(errors);
      toast.error(t.fillTitleMessage);
      return;
    }
    setFeedbackErrors({});

    setSavingFeedback(true);
    try {
      const payload = {
        ...newFeedback,
        subject: newFeedback.subject.trim(),
        message: newFeedback.message.trim(),
      };
      const res = editingFeedbackId
        ? await ptsaFetch(`/feedback-items/${editingFeedbackId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await ptsaFetch("/feedback-items", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t.requestFailed);
      }

      closeFeedbackForm();
      await loadCommunicationData();
      toast.success(editingFeedbackId ? t.feedbackUpdated : t.feedbackSubmitted);
    } catch (error) {
      console.error("Error submitting feedback:", error);
      toast.error(error instanceof Error ? error.message : t.feedbackSubmitFail);
    } finally {
      setSavingFeedback(false);
    }
  }

  function openAnnouncementForm(announcement?: Announcement) {
    if (announcement) {
      setEditingAnnouncementId(announcement.announcement_id);
      setNewAnnouncement({
        title: announcement.title,
        message: announcement.message,
        target_audience: announcement.target_audience || "ALL",
      });
    } else {
      setEditingAnnouncementId(null);
      setNewAnnouncement({ title: "", message: "", target_audience: "ALL" });
    }
    setShowAnnouncementForm(true);
  }

  function closeAnnouncementForm() {
    setShowAnnouncementForm(false);
    setEditingAnnouncementId(null);
    setAnnouncementErrors({});
    setNewAnnouncement({ title: "", message: "", target_audience: "ALL" });
  }

  async function postAnnouncement() {
    const rules: ValidationRules = {
      title: [v.required("Title"), v.maxLength(200, "Title")],
      message: [v.required("Message"), v.maxLength(2000, "Message")],
      target_audience: [v.enum(["ALL", "PTSA", "GRADE_9_10", "GRADE_11_12"], "Target audience")],
    };
    const { isValid, errors } = validateForm(newAnnouncement, rules);
    if (!isValid) {
      setAnnouncementErrors(errors);
      toast.error(t.fillTitleMessage);
      return;
    }
    setAnnouncementErrors({});

    setSavingAnnouncement(true);
    try {
      const payload = {
        ...newAnnouncement,
        title: newAnnouncement.title.trim(),
        message: newAnnouncement.message.trim(),
      };
      const res = editingAnnouncementId
        ? await ptsaFetch(`/ptsa-announcements/${editingAnnouncementId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await ptsaFetch("/ptsa-announcements", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t.requestFailed);
      }

      closeAnnouncementForm();
      await loadCommunicationData();
      toast.success(editingAnnouncementId ? t.announcementUpdated : t.announcementPosted);
    } catch (error) {
      console.error("Error posting announcement:", error);
      toast.error(error instanceof Error ? error.message : t.announcementPostFail);
    } finally {
      setSavingAnnouncement(false);
    }
  }

  async function executeDelete() {
    if (!confirmDelete) return;
    const { type, id } = confirmDelete;
    try {
      const endpoint = type === "feedback" ? `/feedback-items/${id}` : `/ptsa-announcements/${id}`;
      const res = await ptsaFetch(endpoint, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t.requestFailed);
      }
      setConfirmDelete(null);
      await loadCommunicationData();
      toast.success(type === "feedback" ? "Feedback deleted." : "Announcement deleted.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : type === "feedback"
          ? t.feedbackDeleteFail
          : t.announcementDeleteFail
      );
    }
  }

  function feedbackBadgeClass(status: string): string {
    const s = status.toLowerCase();
    if (s === "pending") return "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
    if (s === "reviewed") return "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300";
    return "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
  }

  function feedbackStatusLabel(status: string): string {
    const s = status.toLowerCase();
    if (s === "pending") return t.statusPending;
    if (s === "reviewed") return t.statusReviewed;
    if (s === "responded") return "Responded";
    return t.statusResolved;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.fbTitle}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.fbSubtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => openFeedbackForm()}
            className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
          >
            {t.submitFeedback}
          </button>
          <button
            onClick={() => openAnnouncementForm()}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
          >
            {t.postAnnouncement}
          </button>
        </div>
      </div>

      {loadError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-900/20 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <span>{loadError}</span>
          <button onClick={loadCommunicationData} className="font-semibold underline">
            {t.retry}
          </button>
        </div>
      )}

      {showFeedbackForm && (
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
            {editingFeedbackId ? t.editFeedbackTitle : t.submitFeedback}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.recipientLabel}</label>
              <select
                value={newFeedback.recipient}
                onChange={(e) =>
                  setNewFeedback({
                    ...newFeedback,
                    recipient: e.target.value,
                    recipient_role:
                      e.target.value === "principal"
                        ? "Principal"
                        : e.target.value === "vp_academic"
                        ? "VP Academic"
                        : "VP Admin",
                  })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
              >
                <option value="principal">{t.recipientPrincipal}</option>
                <option value="vp_academic">{t.recipientVpAcademic}</option>
                <option value="vp_admin">{t.recipientVpAdmin}</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.category}</label>
              <select
                value={newFeedback.category}
                onChange={(e) => setNewFeedback({ ...newFeedback, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
              >
                <option value="General">{t.priorityGeneral}</option>
                <option value="Academic">{t.categoryAcademic}</option>
                <option value="Financial">{t.categoryFinancial}</option>
                <option value="Facility">{t.categoryFacility}</option>
                <option value="Policy">{t.categoryPolicy}</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.subjectRequired}</label>
              <input
                type="text"
                value={newFeedback.subject}
                onChange={(e) => setNewFeedback({ ...newFeedback, subject: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${feedbackErrors.subject ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                placeholder={t.subjectPlaceholder}
              />
              {feedbackErrors.subject && <p className="mt-1 text-xs text-red-600">{feedbackErrors.subject}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.messageRequired}</label>
              <textarea
                value={newFeedback.message}
                onChange={(e) => setNewFeedback({ ...newFeedback, message: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none resize-none ${feedbackErrors.message ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                rows={4}
                placeholder={t.feedbackMessagePlaceholder}
              />
              {feedbackErrors.message && <p className="mt-1 text-xs text-red-600">{feedbackErrors.message}</p>}
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={submitFeedback}
              disabled={savingFeedback}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 transition"
            >
              {savingFeedback ? t.saving : editingFeedbackId ? t.saveChanges : t.submitFeedback}
            </button>
            <button
              onClick={closeFeedbackForm}
              disabled={savingFeedback}
              className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-600 transition"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {showAnnouncementForm && (
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
            {editingAnnouncementId ? t.editAnnouncementTitle : t.newAnnouncementTitle}
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.titleRequired}</label>
              <input
                type="text"
                value={newAnnouncement.title}
                onChange={(e) => setNewAnnouncement({ ...newAnnouncement, title: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${announcementErrors.title ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                placeholder={t.announcementTitlePlaceholder}
              />
              {announcementErrors.title && <p className="mt-1 text-xs text-red-600">{announcementErrors.title}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.targetAudience}</label>
              <select
                value={newAnnouncement.target_audience}
                onChange={(e) => setNewAnnouncement({ ...newAnnouncement, target_audience: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
              >
                <option value="ALL">{t.audienceAllParents}</option>
                <option value="PTSA">{t.audiencePtsaOnly}</option>
                <option value="GRADE_9_10">{t.audienceGrade910}</option>
                <option value="GRADE_11_12">{t.audienceGrade1112}</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.messageRequired}</label>
              <textarea
                value={newAnnouncement.message}
                onChange={(e) => setNewAnnouncement({ ...newAnnouncement, message: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none resize-none ${announcementErrors.message ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                rows={4}
                placeholder={t.announcementMessagePlaceholder}
              />
              {announcementErrors.message && <p className="mt-1 text-xs text-red-600">{announcementErrors.message}</p>}
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={postAnnouncement}
              disabled={savingAnnouncement}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 transition"
            >
              {savingAnnouncement ? t.saving : editingAnnouncementId ? t.saveChanges : t.postAnnouncement}
            </button>
            <button
              onClick={closeAnnouncementForm}
              disabled={savingAnnouncement}
              className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-600 transition"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500 dark:text-slate-400">{t.loadingCommunication}</div>
        </div>
      ) : (
        <>
          {/* My Feedback */}
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.myFeedback}</h2>
            <div className="space-y-3">
              {feedback.map((item) => (
                <div key={item.feedback_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-teal-300 dark:hover:border-teal-600 transition">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white text-sm">{item.subject}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {t.toLabel}: {item.recipient_role} • {item.category}
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 whitespace-pre-wrap">{item.message}</p>
                      {item.response && (
                        <div className="mt-3 p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-lg border border-emerald-100 dark:border-emerald-800">
                          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">{t.responseLabel}:</p>
                          <p className="text-sm text-emerald-800 dark:text-emerald-200">{item.response}</p>
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${feedbackBadgeClass(item.status)}`}>
                        {feedbackStatusLabel(item.status)}
                      </span>
                      <div className="flex gap-1">
                        <button
                          onClick={() => openFeedbackForm(item)}
                          className="rounded-lg bg-slate-100 dark:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition"
                        >
                          {t.edit}
                        </button>
                        <button
                          onClick={() => setConfirmDelete({ type: "feedback", id: item.feedback_id })}
                          className="rounded-lg bg-rose-50 dark:bg-rose-900/30 px-2.5 py-1 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-100 transition"
                        >
                          {t.delete}
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 mt-2">{new Date(item.submitted_date).toLocaleDateString(dateLocale)}</p>
                </div>
              ))}
              {feedback.length === 0 && (
                <p className="text-sm text-slate-400">{t.noFeedback}</p>
              )}
            </div>
          </div>

          {/* PTSA Announcements */}
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.schoolAnnouncements}</h2>
            <div className="space-y-3">
              {announcements.map((announcement) => (
                <div key={announcement.announcement_id} className="rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white text-sm">{announcement.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {t.byPrefix} {announcement.created_by} •{" "}
                        {announcement.target_audience === "ALL"
                          ? t.audienceAll
                          : announcement.target_audience === "PTSA"
                          ? t.audiencePtsaOnly
                          : announcement.target_audience === "GRADE_9_10"
                          ? t.audienceGrade910
                          : announcement.target_audience === "GRADE_11_12"
                          ? t.audienceGrade1112
                          : announcement.target_audience}
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 whitespace-pre-wrap">{announcement.message}</p>
                    </div>
                    {(announcement.can_manage ?? true) && typeof announcement.announcement_id === "number" && (
                      <div className="flex shrink-0 gap-1">
                        <button
                          onClick={() => openAnnouncementForm(announcement)}
                          className="rounded-lg bg-slate-100 dark:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition"
                        >
                          {t.edit}
                        </button>
                        <button
                          onClick={() => setConfirmDelete({ type: "announcement", id: announcement.announcement_id })}
                          className="rounded-lg bg-rose-50 dark:bg-rose-900/30 px-2.5 py-1 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-100 transition"
                        >
                          {t.delete}
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-2">{new Date(announcement.created_at).toLocaleDateString(dateLocale)}</p>
                </div>
              ))}
              {announcements.length === 0 && (
                <p className="text-sm text-slate-400">{t.noAnnouncementsAvailable}</p>
              )}
            </div>
          </div>
        </>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {confirmDelete.type === "feedback" ? "Delete feedback?" : "Delete announcement?"}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {confirmDelete.type === "feedback" ? t.feedbackDeleteConfirm : t.announcementDeleteConfirm}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                onClick={executeDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
              >
                {t.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
