"use client";

import React, { useEffect, useState } from "react";
import { vpAdminApi } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAdministrationTranslations } from "@/translations/vp-administration";
import { v, validateForm, validateField, type Validator } from "@/lib/validation";

type Announcement = {
  announcement_id: number | string;
  title: string;
  content: string;
  announcement_type: string;
  target_audience: string;
  created_by: string;
  created_at: string;
  is_active: boolean;
  kind?: string;
};

type Message = {
  message_id: number;
  sender_name: string;
  receiver_name: string;
  content: string;
  timestamp: string;
  is_read: boolean;
};

export default function CommunicationsPage() {
  const { language } = useLanguage();
  const t = vpAdministrationTranslations[language].communicationsPage;
  const [activeTab, setActiveTab] = useState<"announcements" | "messages">("announcements");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    content: "",
    announcement_type: "GENERAL",
    target_audience: "ALL",
  });

  const announcementTypes = ["GENERAL", "URGENT", "ADMINISTRATIVE", "MAINTENANCE"];
  const targetAudiences = ["ALL", "NON_ACADEMIC_STAFF", "TEACHERS", "STUDENTS", "PARENTS"];

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");

  const announcementValidators: Record<string, Validator[]> = {
    title: [v.required("Title"), v.minLength(3, "Title"), v.maxLength(150, "Title")],
    content: [v.required("Content"), v.minLength(5, "Content"), v.maxLength(3000, "Content")],
    announcement_type: [v.enum(announcementTypes, "Type")],
    target_audience: [v.enum(targetAudiences, "Audience")],
  };

  function handleFieldBlur(name: string) {
    const validators = announcementValidators[name];
    if (!validators) return;
    const message = validateField(formData[name as keyof typeof formData], validators, formData as unknown as Record<string, unknown>);
    setFieldErrors(prev => {
      const next = { ...prev };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });
  }

  async function fetchData() {
    setLoading(true);
    try {
      const [annRes, msgRes] = await Promise.all([
        vpAdminApi.get('/announcements'),
        vpAdminApi.get('/messages'),
      ]);

      if (annRes.ok) setAnnouncements(await annRes.json());
      if (msgRes.ok) setMessages(await msgRes.json());
    } catch (error) {
      console.error("Failed to fetch communications data:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setFieldErrors(prev => {
      if (!(name in prev)) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const validation = validateForm(formData as unknown as Record<string, unknown>, announcementValidators);
    setFieldErrors(validation.errors);
    if (!validation.isValid) {
      setFormError(Object.values(validation.errors)[0]);
      return;
    }
    try {
      const res = await vpAdminApi.post('/announcements', {
        ...formData,
        title: formData.title.trim(),
        content: formData.content.trim(),
      });

      if (res.ok) {
        setShowModal(false);
        setFieldErrors({});
        setFormData({ title: "", content: "", announcement_type: "GENERAL", target_audience: "ALL" });
        fetchData();
      }
    } catch (error) {
      console.error("Failed to create announcement:", error);
    }
  }

  async function toggleAnnouncement(announcementId: number | string, currentStatus: boolean) {
    try {
      const res = await vpAdminApi.post(`/announcements/${announcementId}/toggle`, { is_active: !currentStatus });
      if (res.ok) {
        fetchData();
      }
    } catch (error) {
      console.error("Failed to toggle announcement:", error);
    }
  }

  async function deleteAnnouncement(announcementId: number | string) {
    if (!confirm(t.confirmDelete)) return;
    try {
      const res = await vpAdminApi.delete(`/announcements/${announcementId}`);
      if (res.ok) {
        fetchData();
      }
    } catch (error) {
      console.error("Failed to delete announcement:", error);
    }
  }

  function getTypeColor(type: string) {
    switch (type) {
      case "URGENT": return "bg-rose-50 text-rose-700";
      case "ADMINISTRATIVE": return "bg-purple-50 text-purple-700";
      case "MAINTENANCE": return "bg-amber-50 text-amber-700";
      default: return "bg-blue-50 text-blue-700";
    }
  }

  function translateType(type: string) {
    const labels: Record<string, string> = {
      GENERAL: t.general,
      URGENT: t.urgent,
      ADMINISTRATIVE: t.administrative,
      MAINTENANCE: t.maintenance,
    };
    return labels[type] ?? type;
  }

  function translateAudience(audience: string | null | undefined) {
    if (typeof audience !== "string" || audience.length === 0) return "-";

    const labels: Record<string, string> = {
      ALL: t.all,
      NON_ACADEMIC_STAFF: t.nonAcademicStaff,
      TEACHERS: t.teachers,
      STUDENTS: t.students,
      PARENTS: t.parents,
    };
    return labels[audience] ?? audience.replace(/_/g, " ");
  }

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
        </div>
        {activeTab === "announcements" && (
          <button
            onClick={() => { setFieldErrors({}); setFormError(""); setShowModal(true); }}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition"
          >
            {t.postAnnouncement}
          </button>
        )}
      </div>

      <div className="mb-6 border-b border-slate-200">
        <nav className="flex gap-6">
          <button
            onClick={() => setActiveTab("announcements")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "announcements"
                ? "border-b-2 border-purple-600 text-purple-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.announcements} ({announcements.length})
          </button>
          <button
            onClick={() => setActiveTab("messages")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "messages"
                ? "border-b-2 border-purple-600 text-purple-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.messages} ({messages.length})
          </button>
        </nav>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-slate-500">{t.loading}</div>
        </div>
      ) : (
        <>
          {activeTab === "announcements" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.titleColumn}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.type}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.targetAudience}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.createdBy}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.date}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.status}</th>
                      <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-600">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {announcements.map((announcement) => (
                      <tr key={announcement.announcement_id} className="hover:bg-slate-50">
                        <td className="px-6 py-4 text-sm font-medium text-slate-900">{announcement.title}</td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${getTypeColor(announcement.announcement_type)}`}>
                            {translateType(announcement.announcement_type)}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-600">{translateAudience(announcement.target_audience)}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{announcement.created_by}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{new Date(announcement.created_at).toLocaleDateString()}</td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${announcement.is_active ? "bg-orange-50 text-orange-700" : "bg-gray-50 text-gray-700"}`}>
                            {announcement.is_active ? t.active : t.inactive}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {announcement.kind !== "URGENT_ALERT" && (
                              <>
                                <button
                                  onClick={() => toggleAnnouncement(announcement.announcement_id, announcement.is_active)}
                                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${announcement.is_active ? "bg-amber-50 text-amber-700 hover:bg-amber-100" : "bg-orange-50 text-orange-700 hover:bg-orange-100"}`}
                                >
                                  {announcement.is_active ? t.deactivate : t.activate}
                                </button>
                                <button
                                  onClick={() => deleteAnnouncement(announcement.announcement_id)}
                                  className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 transition"
                                >
                                  {t.delete}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {announcements.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400">
                          {t.noAnnouncements}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "messages" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.from}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.to}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.message}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.date}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.status}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {messages.map((message) => (
                      <tr key={message.message_id} className="hover:bg-slate-50">
                        <td className="px-6 py-4 text-sm font-medium text-slate-900">{message.sender_name}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{message.receiver_name}</td>
                        <td className="px-6 py-4 text-sm text-slate-700 max-w-xs truncate">{message.content}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{new Date(message.timestamp).toLocaleString()}</td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${message.is_read ? "bg-orange-50 text-orange-700" : "bg-amber-50 text-amber-700"}`}>
                            {message.is_read ? t.read : t.unread}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {messages.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-400">
                          {t.noMessages}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">{t.newAnnouncement}</h2>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              onBlur={(e) => {
                const name = (e.target as unknown as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).name;
                if (name) handleFieldBlur(name);
              }}
              className="space-y-4"
            >
              {formError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{formError}</div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t.titleRequired}</label>
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleInputChange}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-navy-500 focus:outline-none focus:ring-1 focus:ring-navy-500"
                />
                {fieldErrors.title && <p className="mt-1 text-xs text-rose-600">{fieldErrors.title}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t.typeRequired}</label>
                  <select
                    name="announcement_type"
                    value={formData.announcement_type}
                    onChange={handleInputChange}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-navy-500 focus:outline-none focus:ring-1 focus:ring-navy-500"
                  >
                    {announcementTypes.map(type => (
                      <option key={type} value={type}>{translateType(type)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t.audienceRequired}</label>
                  <select
                    name="target_audience"
                    value={formData.target_audience}
                    onChange={handleInputChange}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-navy-500 focus:outline-none focus:ring-1 focus:ring-navy-500"
                  >
                    {targetAudiences.map(audience => (
                      <option key={audience} value={audience}>{translateAudience(audience)}</option>
                    ))}
                  </select>
                  {fieldErrors.target_audience && <p className="mt-1 text-xs text-rose-600">{fieldErrors.target_audience}</p>}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t.contentRequired}</label>
                <textarea
                  name="content"
                  value={formData.content}
                  onChange={handleInputChange}
                  required
                  rows={4}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-navy-500 focus:outline-none focus:ring-1 focus:ring-navy-500"
                />
                {fieldErrors.content && <p className="mt-1 text-xs text-rose-600">{fieldErrors.content}</p>}
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-navy-600 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700 transition"
                >
                  {t.submitAnnouncement}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
