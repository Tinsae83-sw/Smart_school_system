"use client";

import Link from "next/link";
import {
  Award, Bell, CalendarCheck, CalendarDays, CalendarX, ChartColumn, ClipboardCheck, Clock, Headset, MessageCircle, TrendingDown, TriangleAlert, Users,
} from "lucide-react";
import TrendChart, { TrendPoint } from "./TrendChart";
import { Badge, Card, Child, ForSelectedChild, LoadFailed, PageHeader, PageSkeleton, StatCard } from "./ui";
import { letterFor, useParentData, useParentDates, useParentText } from "./useParentData";

type Alert = { type: "ABSENCE" | "LOW_GRADE" | "DEADLINE"; message: string; date?: string; subject?: string; percent?: number; title?: string };

type Dashboard = {
  summary: {
    average_grade: number | null;
    attendance_rate: number | null;
    assignments_submitted: number;
    total_assignments: number;
    pending_assignments: number;
    upcoming_exams: number;
    conduct_grade: string | null;
  };
  alerts: Alert[];
  performance_trend: TrendPoint[];
  announcements: { announcement_id: number | string; title: string; body: string; created_at?: string; is_urgent?: boolean }[];
};

type Notice = { notice_id: number; title: string; message: string; severity?: string; type?: string; published_at?: string };
type SchoolEvent = { event_id: number | string; title: string; date: string; time?: string; location?: string; description?: string };

const ALERT_STYLE = {
  ABSENCE: { tone: "bad", icon: CalendarX, href: "/parent/attendance" },
  LOW_GRADE: { tone: "warning", icon: TrendingDown, href: "/parent/grades" },
  DEADLINE: { tone: "info", icon: Clock, href: "/parent/assignments" },
} as const;

export default function ParentDashboard() {
  return <ForSelectedChild page={DashboardPage} />;
}

function DashboardPage({ child }: { child: Child }) {
  const t = useParentText();
  const d = t.dashboard;
  const dates = useParentDates();
  const now = new Date();

  const dashboard = useParentData<Dashboard>(`/api/parent/children/${child.student_id}/dashboard`);
  const notifications = useParentData<{ read: boolean }[]>("/api/parent/notifications");
  const notices = useParentData<{ notices?: Notice[] }>("/api/parent/announcements/urgent");
  const calendar = useParentData<{ events?: SchoolEvent[] }>(`/api/parent/events/calendar?month=${now.getMonth() + 1}&year=${now.getFullYear()}`);

  if (dashboard.failed) {
    return (
      <div className="space-y-6">
        <PageHeader title={d.title} child={child} />
        <LoadFailed onRetry={dashboard.reload} />
      </div>
    );
  }
  if (!dashboard.data) return <PageSkeleton />;

  const { summary, alerts, performance_trend: trend, announcements } = dashboard.data;
  const unread = notifications.data ? notifications.data.filter((item) => !item.read).length : null;
  const urgent = notices.data?.notices ?? [];
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  const events = (calendar.data?.events ?? []).filter((event) => event.date.slice(0, 10) >= today).slice(0, 6);

  function alertText(alert: Alert) {
    if (alert.type === "ABSENCE" && alert.date) return d.absenceMsg.replace("{date}", dates.day(alert.date.slice(0, 10)));
    if (alert.type === "LOW_GRADE" && alert.subject) return d.lowGradeMsg.replace("{subject}", alert.subject).replace("{percent}", String(alert.percent));
    if (alert.type === "DEADLINE" && alert.title && alert.date) return d.deadlineMsg.replace("{title}", alert.title).replace("{date}", dates.day(alert.date));
    return alert.message;
  }
  const alertLabel = { ABSENCE: d.absence, LOW_GRADE: d.lowGrade, DEADLINE: d.deadline };

  return (
    <div className="space-y-6">
      <PageHeader title={d.title} child={child} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          href="/parent/grades"
          icon={<ChartColumn aria-hidden className="w-5 h-5" />}
          label={d.avgGrade}
          value={summary.average_grade == null ? null : `${summary.average_grade}%`}
          hint={summary.average_grade == null ? d.noGradesYet : `${t.common.grade} ${letterFor(summary.average_grade)}`}
        />
        <StatCard
          href="/parent/attendance"
          icon={<CalendarCheck aria-hidden className="w-5 h-5" />}
          label={d.attendance}
          value={summary.attendance_rate == null ? null : `${summary.attendance_rate}%`}
          hint={summary.attendance_rate == null ? d.noAttendanceYet : d.last3Months}
        />
        <StatCard
          href="/parent/assignments"
          icon={<ClipboardCheck aria-hidden className="w-5 h-5" />}
          label={d.submitted}
          value={`${summary.assignments_submitted}/${summary.total_assignments}`}
          hint={summary.pending_assignments > 0 ? d.stillToHandIn.replace("{count}", String(summary.pending_assignments)) : d.nothingDue}
        />
        <StatCard
          href="/parent/notifications"
          icon={<Bell aria-hidden className="w-5 h-5" />}
          label={d.unreadNotifications}
          value={unread}
        />
      </div>

      {(summary.conduct_grade || summary.upcoming_exams > 0) && (
        <div className="flex flex-wrap gap-2">
          {summary.conduct_grade && (
            <Link href="/parent/conduct" className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500">
              <Badge>
                <Award aria-hidden className="w-3.5 h-3.5" />
                {t.conduct.conductGrade}: {t.conduct.levels[summary.conduct_grade as keyof typeof t.conduct.levels] ?? summary.conduct_grade}
              </Badge>
            </Link>
          )}
          {summary.upcoming_exams > 0 && (
            <Badge>
              <CalendarDays aria-hidden className="w-3.5 h-3.5" />
              {d.upcomingExams.replace("{count}", String(summary.upcoming_exams))}
            </Badge>
          )}
        </div>
      )}

      {urgent.length > 0 && (
        <section className="rounded-2xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-red-800 dark:text-red-300">
            <TriangleAlert aria-hidden className="w-5 h-5" />
            {d.urgentNotices}
          </h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {urgent.map((notice) => (
              <li key={notice.notice_id} className="rounded-xl bg-white dark:bg-slate-800 border border-red-100 dark:border-red-900 p-4">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{notice.title}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{notice.message}</p>
                {notice.published_at && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{dates.dateTime(notice.published_at)}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {alerts.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-3">{d.recentAlerts}</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {alerts.map((alert) => {
              const { tone, icon: Icon, href } = ALERT_STYLE[alert.type];
              return (
                <Link
                  key={alert.type}
                  href={href}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm transition hover:border-orange-300 dark:hover:border-orange-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                >
                  <Badge tone={tone}>
                    <Icon aria-hidden className="w-3.5 h-3.5" />
                    {alertLabel[alert.type]}
                  </Badge>
                  <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{alertText(alert)}</p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{d.performanceTrend}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">{d.performanceTrendHint}</p>
          {trend.length > 0 ? <TrendChart points={trend} /> : <p className="text-sm text-slate-500 dark:text-slate-400">{d.noPerformanceData}</p>}
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{d.recentAnnouncements}</h2>
          {announcements.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {announcements.map((announcement) => (
                <li key={announcement.announcement_id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-900 dark:text-white text-sm">{announcement.title}</p>
                    {announcement.is_urgent && <Badge tone="bad">{d.urgent}</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{announcement.body}</p>
                  {announcement.created_at && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{dates.day(announcement.created_at)}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">{d.noAnnouncements}</p>
          )}
        </Card>
      </div>

      {events.length > 0 && (
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{d.upcomingSchoolEvents}</h2>
          <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <li key={event.event_id} className="rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-100 dark:border-slate-700 p-4">
                <p className="font-semibold text-slate-900 dark:text-white text-sm">{event.title}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {dates.day(event.date.slice(0, 10))}{event.time ? ` · ${event.time}` : ""}{event.location ? ` · ${event.location}` : ""}
                </p>
                {event.description && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 line-clamp-2">{event.description}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-3">{d.quickActions}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { href: "/parent/messages", label: d.messageTeacher, icon: MessageCircle },
            { href: "/parent/conferences", label: t.conferences.title, icon: Users },
            { href: "/parent/support", label: t.support.title, icon: Headset },
          ].map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-3 rounded-xl border border-orange-100 dark:border-orange-800 bg-orange-50 dark:bg-orange-900/30 p-4 text-sm font-medium text-orange-700 dark:text-orange-300 transition hover:bg-orange-100 dark:hover:bg-orange-900/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <Icon aria-hidden className="w-5 h-5" />
              {label}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
