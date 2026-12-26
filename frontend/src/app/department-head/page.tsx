"use client";

import Link from "next/link";
import React, { useEffect, useState } from "react";
import { DEPARTMENT_HEAD_API_BASE as API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { CHART_PALETTE, PortalBarChart, PortalDonutChart } from "@/components/charts/PortalCharts";

type DashboardMetrics = {
  total_teachers: number;
  total_students: number;
  pending_lesson_plans: number;
  department_performance: number;
  upcoming_evaluations: number;
  resource_requests: number;
};

type TeacherItem = {
  teacher_id: number;
  full_name: string;
  subjects: string[];
  performance_score: number;
  status: string;
};

type LessonPlanItem = {
  plan_id: number;
  teacher_name: string;
  subject: string;
  status: string;
  submitted_date: string;
};

function formatNumber(value: number | undefined) {
  if (value === undefined || value === null) return "0";
  return value.toLocaleString();
}

export default function DepartmentHeadDashboardPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [lessonPlans, setLessonPlans] = useState<LessonPlanItem[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function fetchAll() {
    setLoading(true);
    try {
      const token = getToken("DEPARTMENT_HEAD");
      const headers = { Authorization: `Bearer ${token}` };
      const [dashboardRes, teachersRes, lessonPlansRes, announcementsRes] = await Promise.all([
        fetch(`${API_BASE}/dashboard`, { headers }),
        fetch(`${API_BASE}/teachers`, { headers }),
        fetch(`${API_BASE}/lesson-plans`, { headers }),
        fetch(`${API_BASE}/announcements`, { headers }),
      ]);

      if (!dashboardRes.ok || !teachersRes.ok || !lessonPlansRes.ok) {
        throw new Error("Unable to fetch Department Head data.");
      }

      const [dashboardData, teachersData, lessonPlansData] = await Promise.all([
        dashboardRes.json(),
        teachersRes.json(),
        lessonPlansRes.json(),
      ]);

      setMetrics(dashboardData);
      setTeachers(teachersData.teachers || []);
      setLessonPlans(lessonPlansData);
      if (announcementsRes.ok) {
        setAnnouncements(await announcementsRes.json());
      }
    } catch (error) {
      console.error(error);
      setStatusMessage("Unable to load Department Head dashboard. Check backend connection.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchAll();
  }, []);

  const statCards = [
    { label: "Total Teachers", value: metrics?.total_teachers ?? 0, icon: <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342M6.75 15a.75.75 0 100-1.5.75.75 0 000 1.5zm0 0v-3.675A55.378 55.378 0 0112 8.443m-7.007 11.55A5.981 5.981 0 006.75 15.75v-1.5" /></svg>, color: "bg-amber-50 text-amber-600" },
    { label: "Total Students", value: metrics?.total_students ?? 0, icon: <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342" /></svg>, color: "bg-teal-50 text-teal-600" },
    { label: "Pending Lesson Plans", value: metrics?.pending_lesson_plans ?? 0, icon: <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.642A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" /></svg>, color: "bg-emerald-50 text-emerald-600" },
    { label: "Dept. Performance", value: metrics?.department_performance ? `${metrics.department_performance}%` : "0%", icon: <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75z" /></svg>, color: "bg-navy-50 text-navy-600" },
    { label: "Upcoming Evaluations", value: metrics?.upcoming_evaluations ?? 0, icon: <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>, color: "bg-navy-50 text-navy-600" },
    { label: "Resource Requests", value: metrics?.resource_requests ?? 0, icon: <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25m-17.25 0a2.25 2.25 0 012.25-2.25h12.75a2.25 2.25 0 012.25 2.25m-2.25 0h.008v.008h-.008V7.5z" /></svg>, color: "bg-rose-50 text-rose-600" },
  ];

  const teacherPerfData = teachers.slice(0, 8).map((teacher) => ({
    name: teacher.full_name.split(" ")[0] || teacher.full_name,
    score: Number(teacher.performance_score) || 0,
  }));

  const pendingPlansCount = lessonPlans.filter((p) => p.status === "Pending").length;
  const approvedPlansCount = lessonPlans.filter((p) => p.status === "Approved").length;
  const otherPlansCount = Math.max(0, lessonPlans.length - pendingPlansCount - approvedPlansCount);
  const lessonPlanBreakdown = [
    { name: "Approved", value: approvedPlansCount, color: CHART_PALETTE.teal },
    { name: "Pending", value: pendingPlansCount, color: CHART_PALETTE.gold },
    { name: "Other", value: otherPlansCount, color: CHART_PALETTE.navy },
  ];

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Department Head Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Welcome back. Here is your department overview.</p>
      </div>

      {statusMessage && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">{statusMessage}</div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 mb-8">
        {statCards.map((card) => (
          <div key={card.label} className="rounded-2xl bg-white dark:bg-slate-800 p-5 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.color}`}>
                {card.icon}
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{typeof card.value === 'number' ? formatNumber(card.value) : card.value}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{card.label}</p>
              </div>
            </div>
          </div>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-2 mb-8">
        <PortalBarChart
          title="Teacher Performance Overview"
          subtitle="Performance scores across department teachers"
          data={teacherPerfData}
          xKey="name"
          series={[{ key: "score", label: "Score (%)", color: CHART_PALETTE.teal }]}
          emptyMessage="No teacher performance records yet."
        />
        <PortalDonutChart
          title="Lesson Plan Status Breakdown"
          subtitle="Current review pipeline in your department"
          data={lessonPlanBreakdown}
          centerLabel="Plans"
          emptyMessage="No lesson plans submitted yet."
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_0.6fr]">
        <div className="space-y-6">
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Department Teachers</h2>
                <p className="text-sm text-slate-500">Manage teaching staff</p>
              </div>
              <Link href="/department-head/teachers" className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition">
                View all
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-slate-500">
                    <th className="pb-3 pr-4">Name</th>
                    <th className="pb-3 pr-4">Subjects</th>
                    <th className="pb-3 pr-4">Performance</th>
                    <th className="pb-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teachers.slice(0, 6).map((teacher) => (
                    <tr key={teacher.teacher_id}>
                      <td className="py-3 pr-4 text-sm font-medium text-slate-900">{teacher.full_name}</td>
                      <td className="py-3 pr-4 text-sm text-slate-500">{teacher.subjects.slice(0, 2).join(", ")}{teacher.subjects.length > 2 ? "..." : ""}</td>
                      <td className="py-3 pr-4 text-sm text-slate-500">{teacher.performance_score}%</td>
                      <td className="py-3">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${teacher.status === "Active" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${teacher.status === "Active" ? "bg-emerald-500" : "bg-rose-500"}`} />
                          {teacher.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {teachers.length === 0 && <p className="py-4 text-center text-sm text-slate-400">No teachers found.</p>}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Lesson Plans</h2>
                <p className="text-sm text-slate-500">{lessonPlans.length} pending review</p>
              </div>
              <Link href="/department-head/lesson-plans" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
                Review
              </Link>
            </div>
            <div className="space-y-3">
              {lessonPlans.slice(0, 5).map((plan) => (
                <div key={plan.plan_id} className="rounded-xl border border-slate-200 p-4 hover:border-teal-300 transition">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900 text-sm">{plan.teacher_name}</p>
                      <p className="mt-1 text-xs text-slate-500">{plan.subject}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${plan.status === "Pending" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
                      {plan.status}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">{new Date(plan.submitted_date).toLocaleDateString()}</p>
                </div>
              ))}
              {lessonPlans.length === 0 && <p className="text-sm text-slate-400">No pending lesson plans.</p>}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900">Announcements & Alerts</h2>
            <div className="mt-4 space-y-3 max-h-96 overflow-y-auto pr-1">
              {announcements.slice(0, 10).map((item: any) => (
                <div
                  key={item.announcement_id}
                  className={`rounded-xl border p-3 ${
                    item.kind === "URGENT_ALERT" || item.is_urgent
                      ? "bg-rose-50 border-rose-200"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    {(item.kind === "URGENT_ALERT" || item.is_urgent) && (
                      <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                        {item.severity || "Urgent"}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">{item.content}</p>
                  <p className="mt-2 text-[10px] text-slate-400">{new Date(item.created_at).toLocaleString()}</p>
                </div>
              ))}
              {announcements.length === 0 && <p className="text-sm text-slate-400">No announcements or alerts.</p>}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900">Quick Actions</h2>
            <div className="mt-4 space-y-2">
              <Link href="/department-head/grade-approvals" className="flex items-center gap-3 rounded-xl bg-teal-50 px-4 py-3 text-sm font-medium text-teal-700 hover:bg-teal-100 transition">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-2.48 7.234a9 9 0 1110.87-10.87A9.01 9.01 0 0117.52 17.984z" /></svg>
                Grade Approvals
              </Link>
              <Link href="/department-head/teachers" className="flex items-center gap-3 rounded-xl bg-teal-50 px-4 py-3 text-sm font-medium text-teal-700 hover:bg-teal-100 transition">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zM4 19.235v-.11a6.375 6.375 0 0112.75 0v.109A12.318 12.318 0 0110.374 21c-2.331 0-4.512-.645-6.374-1.766z" /></svg>
                Manage teachers
              </Link>
              <Link href="/department-head/lesson-plans" className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 hover:bg-emerald-100 transition">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.642A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" /></svg>
                Review lesson plans
              </Link>
              <Link href="/department-head/evaluations" className="flex items-center gap-3 rounded-xl bg-navy-50 px-4 py-3 text-sm font-medium text-navy-700 hover:bg-navy-100 transition">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                Teacher evaluations
              </Link>
              <Link href="/department-head/resources" className="flex items-center gap-3 rounded-xl bg-teal-50 px-4 py-3 text-sm font-medium text-teal-700 hover:bg-teal-100 transition">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25m-17.25 0a2.25 2.25 0 012.25-2.25h12.75a2.25 2.25 0 012.25 2.25m-2.25 0h.008v.008h-.008V7.5z" /></svg>
                Allocate resources
              </Link>
              <Link href="/department-head/reports" className="flex items-center gap-3 rounded-xl bg-navy-50 px-4 py-3 text-sm font-medium text-navy-700 hover:bg-navy-100 transition">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z" /><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z" /></svg>
                Department reports
              </Link>
              <Link href="/department-head/analytics" className="flex items-center gap-3 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 hover:bg-rose-100 transition">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75z" /></svg>
                Department analytics
              </Link>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900">System Status</h2>
            <div className="mt-4 flex items-center gap-3">
              <span className={`flex h-3 w-3 rounded-full ${loading ? "bg-amber-400" : metrics ? "bg-emerald-500" : "bg-rose-500"}`} />
              <span className="text-sm text-slate-600">{loading ? "Connecting..." : metrics ? "Backend online" : "Backend offline"}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
