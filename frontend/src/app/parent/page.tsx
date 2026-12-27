"use client";

import { useEffect, useState } from "react";
import { useParent } from "./ParentContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { parentTranslations } from "@/translations/parent";
import { CHART_PALETTE, PortalDonutChart, PortalTrendChart } from "@/components/charts/PortalCharts";

export default function ParentDashboard() {
  const { selectedChildId, selectedChild, authFetch } = useParent();
  const { language } = useLanguage();
  const t = parentTranslations[language === "am" ? "am" : "en"];
  const d = t.dashboard;
  const [dashboard, setDashboard] = useState<any>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [notifications, setNotifications] = useState<any[]>([]);
  const [urgentNotices, setUrgentNotices] = useState<any[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<any[]>([]);

  useEffect(() => {
    if (!selectedChildId) return;
    loadDashboard();
    loadNotifications();
    loadUrgentNotices();
    loadUpcomingEvents();
  }, [selectedChildId]);

  async function loadDashboard() {
    setDashboardError("");
    try {
      const data = await authFetch(`/api/parent/children/${selectedChildId}/dashboard`);
      setDashboard(data);
    } catch {
      setDashboard(null);
      setDashboardError(language === "am" ? "የዳሽቦርድ መረጃን መጫን አልተቻለም።" : "Unable to load dashboard data.");
    }
  }

  async function loadNotifications() {
    try {
      const data = await authFetch("/api/parent/notifications");
      setNotifications(Array.isArray(data) ? data : []);
    } catch {
      setNotifications([]);
    }
  }

  async function loadUrgentNotices() {
    try {
      const data = await authFetch("/api/parent/announcements/urgent");
      setUrgentNotices(data?.notices || []);
    } catch {
      setUrgentNotices([]);
    }
  }

  async function loadUpcomingEvents() {
    try {
      const now = new Date();
      const data = await authFetch(`/api/parent/events/calendar?month=${now.getMonth() + 1}&year=${now.getFullYear()}`);
      const events = (data?.events || []).filter((e: any) => new Date(e.date) >= new Date(now.toISOString().split("T")[0]));
      setUpcomingEvents(events.slice(0, 5));
    } catch {
      setUpcomingEvents([]);
    }
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  if (!selectedChild) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <p className="text-slate-500 dark:text-slate-400 font-medium">{d.noChildSelected}</p>
          <p className="text-sm text-slate-400 dark:text-slate-500 mt-1">{d.linkChild}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{d.title}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {d.overviewFor} {selectedChild.full_name} &middot; {selectedChild.class_name}
        </p>
      </div>

      {dashboardError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          <span>{dashboardError}</span>
          <button type="button" onClick={() => void loadDashboard()} className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800">
            {language === "am" ? "እንደገና ሞክር" : "Retry"}
          </button>
        </div>
      )}

      {/* FR-P10: Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center">
              <svg className="w-5 h-5 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{d.avgGrade}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{dashboard?.summary?.average_grade ?? "—"}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center">
              <svg className="w-5 h-5 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{d.attendance}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{dashboard?.summary?.attendance_rate ?? "—"}%</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center">
              <svg className="w-5 h-5 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{d.submitted}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{dashboard?.summary?.assignments_submitted ?? 0}/{dashboard?.summary?.total_assignments ?? 0}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center">
              <svg className="w-5 h-5 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.058-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{d.alerts}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{unreadCount}</p>
            </div>
          </div>
        </div>
      </div>

      {/* FR-P11: Recent Alerts */}
      {urgentNotices.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-rose-200 dark:border-rose-800 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-rose-700 dark:text-rose-400 mb-4">{d.urgentNotices}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {urgentNotices.map((notice: any) => (
              <div key={notice.notice_id} className="rounded-xl bg-rose-50 dark:bg-rose-900/30 border border-rose-100 dark:border-rose-800 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    {notice.severity || notice.type || d.urgent}
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{notice.title}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{notice.message}</p>
                {notice.published_at && (
                  <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">{new Date(notice.published_at).toLocaleString()}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {dashboard?.alerts?.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{d.recentAlerts}</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {dashboard.alerts.map((alert: any, index: number) => (
              <div
                key={index}
                className={`rounded-xl p-4 border ${
                  alert.type === "ABSENCE"
                    ? "bg-red-50 dark:bg-red-900/30 border-red-100 dark:border-red-800"
                    : alert.type === "LOW_GRADE"
                    ? "bg-amber-50 dark:bg-amber-900/30 border-amber-100 dark:border-amber-800"
                    : "bg-teal-50 dark:bg-teal-900/30 border-teal-100 dark:border-teal-800"
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className={`text-xs font-bold uppercase tracking-wider ${
                    alert.type === "ABSENCE"
                      ? "text-red-600 dark:text-red-400"
                      : alert.type === "LOW_GRADE"
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-teal-600 dark:text-teal-400"
                  }`}>
                    {alert.type === "ABSENCE" ? d.absence : alert.type === "LOW_GRADE" ? d.lowGrade : d.deadline}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">{alert.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* FR-P12: Performance Trend Chart */}
        <PortalTrendChart
          title={d.performanceTrend}
          subtitle={`${d.avgGrade}: ${dashboard?.summary?.average_grade ?? "—"}`}
          data={(dashboard?.performance_trend || []).map((point: any) => ({
            month: point.month,
            score: Number(point.score) || 0,
          }))}
          xKey="month"
          series={[{ key: "score", label: d.avgGrade, color: CHART_PALETTE.teal }]}
          emptyMessage={d.noPerformanceData}
        />

        {/* Assignment Progress Donut */}
        <PortalDonutChart
          title={d.submitted}
          subtitle={`${dashboard?.summary?.assignments_submitted ?? 0}/${dashboard?.summary?.total_assignments ?? 0}`}
          data={[
            { name: d.submitted, value: Number(dashboard?.summary?.assignments_submitted ?? 0), color: CHART_PALETTE.teal },
            {
              name: d.deadline,
              value: Math.max(0, Number(dashboard?.summary?.total_assignments ?? 0) - Number(dashboard?.summary?.assignments_submitted ?? 0)),
              color: CHART_PALETTE.gold,
            },
          ]}
          centerLabel={d.submitted}
          emptyMessage={d.noPerformanceData}
        />
      </div>

      {/* FR-P13: Recent Announcements */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{d.recentAnnouncements}</h2>
        {dashboard?.announcements?.length > 0 ? (
          <div className="space-y-3">
            {dashboard.announcements.map((announcement: any) => (
              <div key={announcement.announcement_id} className="rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-100 dark:border-slate-600 p-4">
                <p className="font-semibold text-slate-900 dark:text-white text-sm">{announcement.title}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{announcement.body}</p>
                {announcement.created_at && (
                  <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">{new Date(announcement.created_at).toLocaleDateString()}</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">{d.noAnnouncements}</p>
        )}
      </div>

      {/* Upcoming School Events */}
      {upcomingEvents.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{d.upcomingSchoolEvents}</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {upcomingEvents.map((event: any) => (
              <div key={event.event_id} className="rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-100 dark:border-slate-600 p-4">
                <p className="font-semibold text-slate-900 dark:text-white text-sm">{event.title}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {event.date}{event.time ? ` · ${event.time}` : ""}
                </p>
                {event.location && (
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{event.location}</p>
                )}
                {event.description && (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 line-clamp-2">{event.description}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Links */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{d.quickActions}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <a href="/parent/grades" className="flex flex-col items-center gap-2 p-4 rounded-xl bg-teal-50 dark:bg-teal-900/30 border border-teal-100 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition">
            <svg className="w-6 h-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <span className="text-sm font-medium text-teal-700 dark:text-teal-300">{d.viewGrades}</span>
          </a>
          <a href="/parent/attendance" className="flex flex-col items-center gap-2 p-4 rounded-xl bg-teal-50 dark:bg-teal-900/30 border border-teal-100 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition">
            <svg className="w-6 h-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span className="text-sm font-medium text-teal-700 dark:text-teal-300">{d.attendance}</span>
          </a>
          <a href="/parent/messages" className="flex flex-col items-center gap-2 p-4 rounded-xl bg-teal-50 dark:bg-teal-900/30 border border-teal-100 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition">
            <svg className="w-6 h-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            <span className="text-sm font-medium text-teal-700 dark:text-teal-300">{d.messageTeacher}</span>
          </a>
          <a href="/parent/conferences" className="flex flex-col items-center gap-2 p-4 rounded-xl bg-teal-50 dark:bg-teal-900/30 border border-teal-100 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition">
            <svg className="w-6 h-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span className="text-sm font-medium text-teal-700 dark:text-teal-300">{t.conferences.title}</span>
          </a>
          <a href="/parent/support" className="flex flex-col items-center gap-2 p-4 rounded-xl bg-teal-50 dark:bg-teal-900/30 border border-teal-100 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition">
            <svg className="w-6 h-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            <span className="text-sm font-medium text-teal-700 dark:text-teal-300">{t.support.title}</span>
          </a>
        </div>
      </div>
    </div>
  );
}
