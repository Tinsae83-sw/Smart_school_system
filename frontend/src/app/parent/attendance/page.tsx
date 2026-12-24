"use client";

import { useEffect, useState } from "react";
import { useParent } from "../ParentContext";
import { MOCK_ATTENDANCE, MOCK_ATTENDANCE_SUMMARY } from "../mockData";
import { useLanguage } from "@/contexts/LanguageContext";
import { parentTranslations } from "@/translations/parent";

export default function AttendancePage() {
  const { selectedChildId, selectedChild, authFetch } = useParent();
  const { language } = useLanguage();
  const t = parentTranslations[language === "am" ? "am" : "en"];
  const a = t.attendance;
  const c = t.common;

  function statusLabel(status: string) {
    switch (status) {
      case "PRESENT": return c.present;
      case "ABSENT": return c.absent;
      case "LATE": return c.late;
      default: return status;
    }
  }
  const [attendance, setAttendance] = useState<any[]>([]);
  const [summary, setSummary] = useState<any[]>([]);
  const [activeView, setActiveView] = useState<"daily" | "summary">("daily");

  useEffect(() => {
    if (!selectedChildId) return;
    loadAttendance();
    loadSummary();
  }, [selectedChildId]);

  async function loadAttendance() {
    try {
      const data = await authFetch(`/api/parent/children/${selectedChildId}/attendance`);
      const attendanceArray = Array.isArray(data) ? data : [];
      setAttendance(attendanceArray);
    } catch {
      setAttendance(MOCK_ATTENDANCE);
    }
  }

  async function loadSummary() {
    try {
      const data = await authFetch(`/api/parent/children/${selectedChildId}/attendance/summary`);
      const summaryArray = Array.isArray(data) ? data : [];
      setSummary(summaryArray);
    } catch {
      setSummary(MOCK_ATTENDANCE_SUMMARY);
    }
  }

  function getStatusStyle(status: string) {
    switch (status) {
      case "PRESENT": return "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800";
      case "ABSENT": return "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800";
      case "LATE": return "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800";
      default: return "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600";
    }
  }

  function getStatusIcon(status: string) {
    switch (status) {
      case "PRESENT":
        return (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        );
      case "ABSENT":
        return (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        );
      case "LATE":
        return (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        );
      default: return null;
    }
  }

  const totalDays = attendance.length;
  const presentDays = attendance.filter((a) => a.status === "PRESENT").length;
  const absentDays = attendance.filter((a) => a.status === "ABSENT").length;
  const lateDays = attendance.filter((a) => a.status === "LATE").length;
  const overallRate = totalDays ? Math.round((presentDays / totalDays) * 100) : 0;

  // FR-P22: Check for recent unexcused absences
  const recentUnexcusedAbsences = attendance.filter(
    (a) => a.status === "ABSENT" && (!a.remark || a.remark.toLowerCase() === "none" || a.remark.trim() === "")
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{a.title}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {selectedChild?.full_name || c.student} &middot; {selectedChild?.class_name || ""}
        </p>
      </div>

      {/* FR-P22: Real-time Absence Notification */}
      {recentUnexcusedAbsences.length > 0 && (
        <div className="rounded-2xl bg-red-50 dark:bg-red-900/30 border border-red-100 dark:border-red-800 p-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-800 flex items-center justify-center flex-shrink-0">
              <svg className="w-5 h-5 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <div>
              <p className="font-semibold text-red-800 dark:text-red-300">{a.absenceAlert}</p>
              <p className="text-sm text-red-700 dark:text-red-400 mt-1">
                {a.unexcusedAbsences.replace("{name}", selectedChild?.full_name || "").replace("{count}", String(recentUnexcusedAbsences.length))}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {recentUnexcusedAbsences.map((a, i) => (
                  <span key={i} className="rounded-lg bg-red-100 dark:bg-red-800 px-2 py-1 text-xs font-medium text-red-700 dark:text-red-300">
                    {a.date}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm text-center">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{a.overallRate}</p>
          <p className="text-3xl font-bold text-slate-900 dark:text-white mt-2">{overallRate}%</p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm text-center">
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">{c.present}</p>
          <p className="text-3xl font-bold text-emerald-700 dark:text-emerald-300 mt-2">{presentDays}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm text-center">
          <p className="text-xs font-medium text-red-600 dark:text-red-400 uppercase tracking-wider">{c.absent}</p>
          <p className="text-3xl font-bold text-red-700 dark:text-red-300 mt-2">{absentDays}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm text-center">
          <p className="text-xs font-medium text-amber-600 dark:text-amber-400 uppercase tracking-wider">{c.late}</p>
          <p className="text-3xl font-bold text-amber-700 dark:text-amber-300 mt-2">{lateDays}</p>
        </div>
      </div>

      {/* View Toggle */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setActiveView("daily")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeView === "daily" ? "bg-orange-600 text-white" : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700"
          }`}
        >
          {a.dailyRecord}
        </button>
        <button
          onClick={() => setActiveView("summary")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeView === "summary" ? "bg-orange-600 text-white" : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700"
          }`}
        >
          {a.monthlySummary}
        </button>
      </div>

      {/* FR-P19: Daily Attendance Record */}
      {activeView === "daily" && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{a.dailyAttendance}</h2>
          </div>
          {attendance.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-700">
              {attendance.map((entry, index) => (
                <div key={`${entry.attendance_id}-${entry.date}-${index}`} className="px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-700 transition">
                  <div className="flex items-center gap-4">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${getStatusStyle(entry.status)}`}>
                      {getStatusIcon(entry.status)}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{new Date(entry.date).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>
                      {/* FR-P21: Attendance Remarks */}
                      {entry.remark && entry.remark.trim() && entry.remark.toLowerCase() !== "none" && (
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-medium">{a.remark}</span> {entry.remark}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className={`rounded-xl px-3 py-1.5 text-xs font-bold border ${getStatusStyle(entry.status)}`}>
                    {statusLabel(entry.status)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center">
              <p className="text-slate-500 dark:text-slate-400">{a.noAttendanceRecords}</p>
            </div>
          )}
        </div>
      )}

      {/* FR-P20: Attendance Summary by Month/Term */}
      {activeView === "summary" && (
        <div className="space-y-4">
          {summary.length > 0 ? (
            summary.map((month) => (
              <div key={month.month} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-slate-900 dark:text-white">{month.month}</h3>
                  <span className={`rounded-xl px-3 py-1.5 text-sm font-bold ${
                    month.percentage >= 90 ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300" : month.percentage >= 75 ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300" : "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300"
                  }`}>
                    {month.percentage}% {c.present}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="h-4 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden mb-4">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      month.percentage >= 90 ? "bg-emerald-500" : month.percentage >= 75 ? "bg-amber-500" : "bg-red-500"
                    }`}
                    style={{ width: `${month.percentage}%` }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 sm:gap-4 text-center">
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/30 p-3">
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{c.present}</p>
                    <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300">{month.present}</p>
                  </div>
                  <div className="rounded-xl bg-red-50 dark:bg-red-900/30 p-3">
                    <p className="text-xs text-red-600 dark:text-red-400 font-medium">{c.absent}</p>
                    <p className="text-lg font-bold text-red-700 dark:text-red-300">{month.absent}</p>
                  </div>
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-900/30 p-3">
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">{c.late}</p>
                    <p className="text-lg font-bold text-amber-700 dark:text-amber-300">{month.late}</p>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 shadow-sm text-center">
              <p className="text-slate-500 dark:text-slate-400">{a.noAttendanceSummary}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
