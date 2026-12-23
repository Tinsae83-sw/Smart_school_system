"use client";

import { useCallback, useEffect, useState } from "react";
import { ptsaFetch } from "@/lib/api";
import { toast } from "@/components/Toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type Announcement = {
  announcement_id: string | number;
  raw_id?: number;
  source?: "PTSA" | "SCHOOL" | "ALERT";
  title: string;
  message: string;
  created_by: string;
  created_by_role: string;
  created_at: string;
  target_audience: string;
  priority: string;
  is_active: boolean;
  can_manage?: boolean;
};

export default function AnnouncementsPage() {
  const { language } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState({
    title: "",
    message: "",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await ptsaFetch("/announcements");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setLoadError(body.error || "Unable to load announcements.");
        return;
      }
      setAnnouncements(await res.json());
    } catch (error) {
      console.error("Error loading announcements:", error);
      setLoadError("Failed to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  function openNewForm() {
    setEditingId(null);
    setForm({ title: "", message: "" });
    setShowForm(true);
  }

  function openEditForm(item: Announcement) {
    if (typeof item.raw_id !== "number") return;
    setEditingId(item.raw_id);
    setForm({ title: item.title, message: item.message });
    setShowForm(true);
  }

  async function saveAnnouncement() {
    const rules: ValidationRules = {
      title: [v.required("Title"), v.maxLength(200, "Title")],
      message: [v.required("Message"), v.maxLength(2000, "Message")],
    };
    const { isValid, errors } = validateForm(form, rules);
    if (!isValid) {
      setFormErrors(errors);
      toast.error(t.fillTitleMessage);
      return;
    }
    setFormErrors({});

    setSaving(true);
    try {
      const endpoint = editingId ? `/announcements/${editingId}` : "/announcements";
      const method = editingId ? "PUT" : "POST";
      const res = await ptsaFetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(),
          message: form.message.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.announcementPostFail);
        return;
      }
      setShowForm(false);
      setEditingId(null);
      setFormErrors({});
      setForm({ title: "", message: "" });
      await loadAnnouncements();
      toast.success(editingId ? t.announcementUpdated : t.announcementPosted);
    } catch (error) {
      console.error("Error saving announcement:", error);
      toast.error(t.announcementPostFail);
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchive(item: Announcement) {
    if (typeof item.raw_id !== "number") return;
    try {
      const res = await ptsaFetch(`/announcements/${item.raw_id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !item.is_active }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.requestFailed);
        return;
      }
      await loadAnnouncements();
      toast.success(item.is_active ? "Announcement archived." : "Announcement restored.");
    } catch {
      toast.error(t.requestFailed);
    }
  }

  async function deleteAnnouncement(id: number) {
    try {
      const res = await ptsaFetch(`/announcements/${id}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.announcementDeleteFail);
        return;
      }
      setConfirmDeleteId(null);
      await loadAnnouncements();
      toast.success("Announcement deleted.");
    } catch {
      toast.error(t.announcementDeleteFail);
    }
  }

  const filteredAnnouncements = announcements.filter((a) => {
    if (filter !== "all" && a.priority !== filter) return false;
    if (sourceFilter === "PTSA" && a.source !== "PTSA" && a.created_by_role !== "PTSA") return false;
    if (sourceFilter === "SCHOOL" && (a.source === "PTSA" || a.created_by_role === "PTSA")) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        a.title.toLowerCase().includes(q) ||
        a.message.toLowerCase().includes(q) ||
        a.created_by.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const priorityCounts = {
    all: announcements.length,
    Urgent: announcements.filter((a) => a.priority === "Urgent").length,
    Important: announcements.filter((a) => a.priority === "Important").length,
    General: announcements.filter((a) => a.priority === "General").length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.annTitle}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.annSubtitle}</p>
        </div>
        <button
          onClick={openNewForm}
          className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
        >
          {t.postAnnouncement}
        </button>
      </div>

      {loadError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">
          <span>{loadError}</span>
          <button onClick={loadAnnouncements} className="font-semibold underline">
            {t.retry}
          </button>
        </div>
      )}

      {showForm && (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
            {editingId ? t.editAnnouncementTitle : t.newAnnouncementTitle}
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t.titleRequired}
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${formErrors.title ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                placeholder={t.announcementTitlePlaceholder}
              />
              {formErrors.title && <p className="mt-1 text-xs text-red-600">{formErrors.title}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t.messageRequired}
              </label>
              <textarea
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none resize-none ${formErrors.message ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                rows={4}
                placeholder={t.announcementMessagePlaceholder}
              />
              {formErrors.message && <p className="mt-1 text-xs text-red-600">{formErrors.message}</p>}
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={saveAnnouncement}
              disabled={saving}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 transition"
            >
              {saving ? t.saving : editingId ? t.saveChanges : t.postAnnouncement}
            </button>
            <button
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              disabled={saving}
              className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-600 transition"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {Object.keys(priorityCounts).map((priority) => (
            <button
              key={priority}
              onClick={() => setFilter(priority)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition ${
                filter === priority
                  ? "bg-teal-600 text-white"
                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
              }`}
            >
              {priority === "all"
                ? t.all
                : priority === "Urgent"
                ? t.priorityUrgent
                : priority === "Important"
                ? t.priorityImportant
                : t.priorityGeneral}{" "}
              ({priorityCounts[priority as keyof typeof priorityCounts]})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 flex-1 sm:flex-initial justify-end">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Sources</option>
            <option value="PTSA">PTSA</option>
            <option value="SCHOOL">School Administration</option>
          </select>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search announcements..."
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-teal-500 outline-none min-w-[200px]"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500 dark:text-slate-400">{t.loadingAnnouncements}</div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAnnouncements.map((announcement) => (
            <div
              key={announcement.announcement_id}
              className={`rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700 ${
                !announcement.is_active ? "opacity-75" : ""
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        announcement.priority === "Urgent"
                          ? "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                          : announcement.priority === "Important"
                          ? "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                          : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {announcement.priority === "Urgent"
                        ? t.priorityUrgent
                        : announcement.priority === "Important"
                        ? t.priorityImportant
                        : t.priorityGeneral}
                    </span>
                    <span className="rounded-full bg-blue-50 dark:bg-blue-900/30 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300">
                      {announcement.created_by_role}
                    </span>
                    {announcement.target_audience !== "ALL" && (
                      <span className="rounded-full bg-purple-50 dark:bg-purple-900/30 px-2.5 py-0.5 text-xs font-medium text-purple-700 dark:text-purple-300">
                        {announcement.target_audience}
                      </span>
                    )}
                    {!announcement.is_active && (
                      <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t.archived}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{announcement.title}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    {t.byLabel} {announcement.created_by} •{" "}
                    {new Date(announcement.created_at).toLocaleDateString(dateLocale)}
                  </p>
                </div>

                {announcement.can_manage && typeof announcement.raw_id === "number" && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => openEditForm(announcement)}
                      className="rounded-lg bg-slate-100 dark:bg-slate-700 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition"
                    >
                      {t.edit}
                    </button>
                    <button
                      onClick={() => toggleArchive(announcement)}
                      className="rounded-lg bg-amber-50 dark:bg-amber-900/30 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-100 transition"
                    >
                      {announcement.is_active ? "Archive" : "Restore"}
                    </button>
                    <button
                      onClick={() => setConfirmDeleteId(announcement.raw_id!)}
                      className="rounded-lg bg-rose-50 dark:bg-rose-900/30 px-3 py-1 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-100 transition"
                    >
                      {t.delete}
                    </button>
                  </div>
                )}
              </div>
              <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{announcement.message}</p>
            </div>
          ))}
          {filteredAnnouncements.length === 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-12 shadow-sm border border-slate-200 dark:border-slate-700 text-center">
              <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                </svg>
              </div>
              <p className="text-slate-500 dark:text-slate-300 font-medium">{t.noAnnouncements}</p>
              <p className="text-sm text-slate-400 mt-1">{t.noAnnouncementsHint}</p>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setConfirmDeleteId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Delete announcement?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {t.announcementDeleteConfirm}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => deleteAnnouncement(confirmDeleteId)}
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
