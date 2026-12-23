"use client";

import { useEffect, useState } from "react";
import { useStudent } from "../StudentContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { studentTranslations } from "@/translations/student";

export default function StudentNotifications() {
  const { authFetch, refreshUnreadCount } = useStudent();
  const { language } = useLanguage();
  const t = studentTranslations[language === "am" ? "am" : "en"].notifications;
  const [notifications, setNotifications] = useState<any[]>([]);
  const [filter, setFilter] = useState<"ALL" | "ASSIGNMENT" | "GRADE" | "ATTENDANCE" | "MESSAGE" | "SYSTEM" | "EVALUATION">("ALL");

  useEffect(() => {
    loadNotifications();
  }, []);

  async function loadNotifications() {
    try {
      const data = await authFetch("/api/student/notifications");
      setNotifications(Array.isArray(data) ? data : []);
      refreshUnreadCount?.();
    } catch {
      setNotifications([]);
    }
  }

  async function handleMarkRead(notificationId: number) {
    try {
      await authFetch("/api/student/notifications/read", {
        method: "POST",
        body: JSON.stringify({ notificationId }),
      });
      await loadNotifications();
      refreshUnreadCount?.();
    } catch (error) {
      console.error(error);
    }
  }

  async function handleMarkAllRead() {
    try {
      await authFetch("/api/student/notifications/read", {
        method: "POST",
        body: JSON.stringify({ notificationId: "all" }),
      });
      await loadNotifications();
      refreshUnreadCount?.();
    } catch (error) {
      console.error(error);
    }
  }

  const types = ["ALL", "ASSIGNMENT", "GRADE", "ATTENDANCE", "MESSAGE", "SYSTEM", "EVALUATION"] as const;
  const filtered = filter === "ALL" ? notifications : notifications.filter((n) => n.type === filter);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.title}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t.subtitle}</p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition"
          >
            {t.markAllRead} ({unreadCount})
          </button>
        )}
      </div>

      {/* FR-S33: Filter by type */}
      <div className="flex gap-2 flex-wrap">
        {types.map((type) => (
          <button
            key={type}
            onClick={() => setFilter(type)}
            className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
              filter === type
                ? "bg-orange-600 text-white"
                : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
            }`}
          >
            {t.types[type as keyof typeof t.types]}
          </button>
        ))}
      </div>

      {/* Notification List */}
      <div className="space-y-3">
        {filtered.length > 0 ? (
          filtered.map((notification) => (
            <div key={notification.id} className={`bg-white dark:bg-slate-800 rounded-2xl border p-5 shadow-sm transition ${
              notification.read ? "border-slate-200 dark:border-slate-700" : "border-orange-200 dark:border-orange-800 bg-orange-50/30 dark:bg-orange-900/20"
            }`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                    notification.type === "ASSIGNMENT" ? "bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400" :
                    notification.type === "GRADE" ? "bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400" :
                    notification.type === "ATTENDANCE" ? "bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400" :
                    notification.type === "MESSAGE" ? "bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400" :
                    notification.type === "EVALUATION" ? "bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400" :
                    "bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                  }`}>
                    {notification.type === "ASSIGNMENT" ? "A" :
                     notification.type === "GRADE" ? "G" :
                     notification.type === "ATTENDANCE" ? "AT" :
                     notification.type === "MESSAGE" ? "M" :
                     notification.type === "EVALUATION" ? "E" : "S"}
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-slate-900 dark:text-white text-sm">{notification.title}</p>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{notification.content}</p>
                    <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">{new Date(notification.sent_at).toLocaleString()}</p>
                    {notification.type === "EVALUATION" && notification.metadata?.evaluation_url && (
                      <a
                        href={notification.metadata.evaluation_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-2 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 transition"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                        {t.completeEvaluation}
                      </a>
                    )}
                  </div>
                </div>
                {/* FR-S34: Mark as read */}
                {!notification.read && (
                  <button
                    onClick={() => handleMarkRead(notification.id)}
                    className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 transition whitespace-nowrap"
                  >
                    {t.markRead}
                  </button>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center">
            <p className="text-slate-500 dark:text-slate-400">{t.empty}</p>
          </div>
        )}
      </div>
    </div>
  );
}
