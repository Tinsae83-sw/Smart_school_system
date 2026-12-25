"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken } from "@/lib/auth";
import { expireSession } from "@/lib/session";
import { API_BASE } from "../shared";
import { useLanguage } from "@/contexts/LanguageContext";
import { teacherTranslations } from "@/translations/teacher";
import { CHART_PALETTE, PortalBarChart, PortalDonutChart } from "@/components/charts/PortalCharts";

export default function TeacherDashboardPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = teacherTranslations[language];
  const [dashboard, setDashboard] = useState<any>(null);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken("TEACHER");
    if (!token) {
      router.push("/login");
      return;
    }
    loadDashboard(token);
  }, [router]);

  async function loadDashboard(token: string) {
    try {
      const response = await fetch(`${API_BASE}/api/teacher/dashboard`, {
        headers: { 
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        }
      });
      
      if (!response.ok) {
        if (response.status === 401) {
          expireSession();
          return;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      setDashboard(data);
    } catch (e) { console.error(e); }

    try {
      const annResponse = await fetch(`${API_BASE}/api/teacher/announcements`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        }
      });
      if (annResponse.ok) {
        setAnnouncements(await annResponse.json());
      }
    } catch (e) { console.error(e); }
    setLoading(false);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-12 h-12 border-4 border-navy-200 border-t-teal-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 mb-6">{t.dashboard}</h1>
      
      {/* Quick Stats */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t.totalClasses}</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 mt-1">{dashboard?.stats?.totalClasses || 0}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-navy-100 dark:bg-navy-900 flex items-center justify-center">
              <svg className="w-6 h-6 text-navy-600 dark:text-navy-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t.totalStudents}</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 mt-1">{dashboard?.stats?.totalStudents || 0}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center">
              <svg className="w-6 h-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t.pendingSubmissions}</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 mt-1">{dashboard?.stats?.pendingTasks?.ungradedSubmissions || 0}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-amber-100 dark:bg-amber-900 flex items-center justify-center">
              <svg className="w-6 h-6 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t.todaysAttendance}</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 mt-1">{dashboard?.stats?.attendanceRate || 0}%</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-teal-100 dark:bg-teal-900 flex items-center justify-center">
              <svg className="w-6 h-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
            </div>
          </div>
        </div>
      </div>

      {/* Visualizations */}
      <div className="grid gap-6 lg:grid-cols-2 mb-8">
        <PortalBarChart
          title={t.dashboard}
          subtitle={`${t.totalClasses} · ${t.totalStudents} · ${t.pendingSubmissions}`}
          data={[
            { name: t.totalClasses, count: Number(dashboard?.stats?.totalClasses || 0) },
            { name: t.totalStudents, count: Number(dashboard?.stats?.totalStudents || 0) },
            { name: t.pendingSubmissions, count: Number(dashboard?.stats?.pendingTasks?.ungradedSubmissions || 0) },
          ]}
          xKey="name"
          series={[{ key: "count", label: "Count", color: CHART_PALETTE.teal }]}
        />
        <PortalDonutChart
          title={t.todaysAttendance}
          subtitle={`${dashboard?.stats?.attendanceRate || 0}%`}
          data={[
            { name: "Present (%)", value: Number(dashboard?.stats?.attendanceRate || 0), color: CHART_PALETTE.teal },
            { name: "Absent (%)", value: Math.max(0, 100 - Number(dashboard?.stats?.attendanceRate || 0)), color: CHART_PALETTE.gold },
          ]}
          centerLabel="Rate"
        />
      </div>

      {/* Today's Schedule */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none mb-6">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4">{t.todaysSchedule}</h2>
        {dashboard?.todaySchedule && dashboard.todaySchedule.length > 0 ? (
          <div className="space-y-3">
            {dashboard.todaySchedule.map((schedule: any, index: number) => (
              <div key={index} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-700 rounded-xl">
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{schedule.subject}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{t.classLabel} {schedule.class} - {t.room} {schedule.room}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{schedule.time}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{t.period} {schedule.period}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-slate-500 dark:text-slate-400">{t.noClassesToday}</p>
        )}
      </div>

      {/* School Announcements & Alerts */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none mb-6">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4">{t.announcementsAlerts}</h2>
        {announcements.length > 0 ? (
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {announcements.slice(0, 10).map((item: any) => (
              <div
                key={item.announcement_id}
                className={`rounded-xl border p-4 ${
                  item.kind === "URGENT_ALERT" || item.is_urgent
                    ? "bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800"
                    : "bg-slate-50 dark:bg-slate-700 border-slate-200 dark:border-slate-600"
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <p className="font-medium text-slate-900 dark:text-slate-100">{item.title}</p>
                  {(item.kind === "URGENT_ALERT" || item.is_urgent) && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-100 dark:bg-rose-900/40 px-2 py-0.5 rounded-full">
                      {item.severity || t.urgent}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">{item.content}</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">{new Date(item.created_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-slate-500 dark:text-slate-400">{t.noAnnouncements}</p>
        )}
      </div>

      {/* Quick Actions */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-6">
        <button
          onClick={() => router.push("/teacher/attendance")}
          className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none text-left hover:border-teal-400 dark:hover:border-teal-600 hover:bg-teal-50/50 dark:hover:bg-teal-900/10 transition group"
        >
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center group-hover:bg-teal-200 dark:group-hover:bg-teal-800/60 transition">
              <svg className="w-6 h-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 012-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
            </div>
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">{t.takeAttendance}</p>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t.markStudentAttendance}</p>
            </div>
          </div>
        </button>

        <button
          onClick={() => router.push("/teacher/assignment")}
          className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none text-left hover:border-teal-400 dark:hover:border-teal-600 hover:bg-teal-50/50 dark:hover:bg-teal-900/10 transition group"
        >
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center group-hover:bg-teal-200 dark:group-hover:bg-teal-800/60 transition">
              <svg className="w-6 h-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            </div>
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">{t.manageAssignments}</p>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t.createGradeAssignments}</p>
            </div>
          </div>
        </button>

        <button
          onClick={() => router.push("/teacher/grade")}
          className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none text-left hover:border-teal-400 dark:hover:border-teal-600 hover:bg-teal-50/50 dark:hover:bg-teal-900/10 transition group"
        >
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center group-hover:bg-teal-200 dark:group-hover:bg-teal-800/60 transition">
              <svg className="w-6 h-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
            </div>
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">{t.enterGrades}</p>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t.gradeStudentWork}</p>
            </div>
          </div>
        </button>
      </div>

      {/* Recent Activity */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4">{t.recentActivity}</h2>
        {dashboard?.recentActivity && dashboard.recentActivity.length > 0 ? (
          <div className="space-y-3">
            {dashboard.recentActivity.map((activity: any, index: number) => (
              <div key={index} className="flex items-center gap-4 p-3 border-b border-slate-100 dark:border-slate-700 last:border-0">
                <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-sm">
                  {activity.type === "submission" ? "📝" : activity.type === "attendance" ? "📅" : "📌"}
                </div>
                <div className="flex-1">
                  <p className="text-sm text-slate-900 dark:text-slate-100">{activity.description}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{new Date(activity.timestamp).toLocaleString()}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-slate-500 dark:text-slate-400">{t.noRecentActivity}</p>
        )}
      </div>
    </div>
  );
}
