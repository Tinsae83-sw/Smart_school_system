"use client";

import Link from "next/link";
import React, { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAcademicTranslations } from "@/translations/vp-academic";
import { vpAcademicApi } from "@/lib/api";

type DashboardMetrics = {
  total_students: number;
  total_teachers: number;
  attendance_rate: number;
  pass_rate: number;
  average_grades_by_subject: Record<string, string>;
  pending_lesson_plans: number;
  academic_year: string;
};

type TeacherItem = {
  teacher_id: number;
  full_name: string;
  department: string;
  subjects: string[];
  status: string;
};

type AcademicTerm = {
  term_number: number;
  name: string;
  start_date: string;
  end_date: string;
  exam_start_date?: string | null;
  exam_end_date?: string | null;
  break_periods?: string;
};

type CalendarData = {
  year_name: string;
  terms: AcademicTerm[];
};

export default function VPAcademicDashboardPage() {
  const { language } = useLanguage();
  const t = vpAcademicTranslations[language];
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [calendar, setCalendar] = useState<CalendarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    async function fetchAll() {
      setLoading(true);
      try {
        const [dashboardRes, teachersRes, calendarRes] = await Promise.all([
          vpAcademicApi.get("/dashboard"),
          vpAcademicApi.get("/teachers"),
          vpAcademicApi.get("/academic-calendar"),
        ]);

        if (dashboardRes.ok) {
          setMetrics(await dashboardRes.json());
        }
        if (teachersRes.ok) {
          const teachersData = await teachersRes.json();
          setTeachers(
            Array.isArray(teachersData)
              ? teachersData.map((row: any) => ({
                  teacher_id: row.teacher_id,
                  full_name: row.user?.full_name || row.full_name || "Unknown",
                  department: row.department || "Unassigned",
                  subjects: row.subjects || [],
                  status: row.user?.is_active !== false ? "Active" : "Inactive",
                }))
              : []
          );
        }
        if (calendarRes.ok) {
          setCalendar(await calendarRes.json());
        }
      } catch (error) {
        console.error(error);
        setStatusMessage("Unable to load VP Academic dashboard. Check backend connection.");
      } finally {
        setLoading(false);
      }
    }
    fetchAll();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[360px]">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-teal-200 border-t-teal-600 rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t.loadingDashboard}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Header matching Principal Panel */}
      <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-slate-900 dark:text-white">{t.dashboardTitle}</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{t.welcomeMessage}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/vp-academic/exams" className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50">
            Exam Scheduler
          </Link>
          <Link href="/vp-academic/timetables" className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700">
            Semester Plan &amp; Timetable
          </Link>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/30 px-4 py-2.5 text-sm text-amber-800 dark:text-amber-300">
          {statusMessage}
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {[
          { label: t.totalTeachers, value: (metrics?.total_teachers ?? 0).toLocaleString(), tone: "text-teal-700 dark:text-teal-300" },
          { label: t.totalStudents, value: (metrics?.total_students ?? 0).toLocaleString(), tone: "text-sky-700 dark:text-sky-300" },
          { label: t.passRate, value: `${metrics?.pass_rate ?? 0}%`, tone: "text-emerald-700 dark:text-emerald-300" },
          { label: t.attendanceRate, value: `${metrics?.attendance_rate ?? 0}%`, tone: "text-indigo-700 dark:text-indigo-300" },
          { label: t.pendingLessonPlans, value: String(metrics?.pending_lesson_plans ?? 0), tone: "text-amber-700 dark:text-amber-300" },
          { label: t.academicYear, value: calendar?.year_name || metrics?.academic_year || "N/A", tone: "text-slate-900 dark:text-white" },
        ].map((card) => (
          <div key={card.label} className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
            <p className={`text-xl font-bold mt-1 ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </section>

      {/* Principal 2-Term Academic Calendar Overview */}
      {calendar?.terms && calendar.terms.length > 0 && (
        <section className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
            <div>
              <h2 className="text-slate-900 dark:text-white">Academic Calendar ({calendar.year_name})</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">2-Term schedule set by Principal</p>
            </div>
            <Link href="/vp-academic/timetables" className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline">
              Plan Term Events →
            </Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {calendar.terms.map((term) => (
              <div key={term.term_number} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-3.5">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-bold text-teal-800 dark:text-teal-300">{term.name}</span>
                  <span className="rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] font-semibold">
                    Term {term.term_number}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Classes: <span className="font-semibold">{term.start_date}</span> → <span className="font-semibold">{term.end_date}</span>
                </p>
                {term.exam_start_date && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Exams: {term.exam_start_date} → {term.exam_end_date || term.end_date}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Content Grid */}
      <div className="grid gap-5 xl:grid-cols-[1.45fr_0.55fr]">
        {/* Teachers Snapshot */}
        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <div>
              <h2 className="text-slate-900 dark:text-white">{t.teachers}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.manageTeachingStaff}</p>
            </div>
            <Link href="/vp-academic/teachers" className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700">
              {t.viewAll}
            </Link>
          </div>
          {teachers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">{t.noTeachersFound}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-slate-50 dark:bg-slate-700/70">
                  <tr className="text-left">
                    <th className="px-5">{t.name}</th>
                    <th className="px-5">{t.department}</th>
                    <th className="px-5">{t.subjects}</th>
                    <th className="px-5">{t.status}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {teachers.slice(0, 7).map((teacher) => (
                    <tr key={teacher.teacher_id}>
                      <td className="px-5 text-sm font-medium text-slate-900 dark:text-white">{teacher.full_name}</td>
                      <td className="px-5 text-xs text-slate-500 dark:text-slate-400">{teacher.department}</td>
                      <td className="px-5 text-xs text-slate-500 dark:text-slate-400 max-w-xs truncate">
                        {teacher.subjects.length ? teacher.subjects.join(", ") : "—"}
                      </td>
                      <td className="px-5">
                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800 px-2.5 py-0.5 text-[11px] font-semibold">
                          {teacher.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Quick Actions matching Principal style */}
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
            <h2 className="text-slate-900 dark:text-white mb-3">{t.quickActions}</h2>
            <div className="grid gap-2">
              {[
                { href: "/vp-academic/timetables", label: "Semester Plan & Timetables" },
                { href: "/vp-academic/exams", label: "Exam Scheduler & Results" },
                { href: "/vp-academic/teachers", label: t.manageTeachers },
                { href: "/vp-academic/students", label: t.manageStudents },
                { href: "/vp-academic/courses", label: "Curriculum & Subjects" },
                { href: "/vp-academic/attendance", label: "Student Attendance & Grades" },
                { href: "/vp-academic/reports", label: t.academicReportsAction },
                { href: "/vp-academic/supervision", label: "Lesson Plans, Dept Heads & Notices" },
                { href: "/vp-academic/settings", label: "VP Profile Settings" },
              ].map((act) => (
                <Link
                  key={act.href}
                  href={act.href}
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-teal-50 hover:text-teal-800 dark:hover:bg-teal-900/30 transition"
                >
                  <span>{act.label}</span>
                  <span>→</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
