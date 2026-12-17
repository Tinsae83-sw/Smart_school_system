"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken } from "@/lib/auth";
import { authFetch, formatDisplayDate, Toast } from "../shared";

interface ClassSubject {
  class_subject_id: number;
  class_id: number;
  school_class?: { class_id?: number; class_name: string };
  subject?: { subject_name: string };
}

interface Student {
  student_id: number;
  student_number: string;
  user?: { full_name: string; email: string };
  full_name?: string;
}

function letterBadgeColor(letter: string) {
  switch ((letter || "").toUpperCase()) {
    case "A": return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300";
    case "B": return "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300";
    case "C": return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";
    case "D": return "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300";
    default: return "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300";
  }
}

function scoreBarColor(pct: number) {
  if (pct >= 80) return "bg-emerald-500";
  if (pct >= 65) return "bg-blue-500";
  if (pct >= 50) return "bg-amber-500";
  return "bg-rose-500";
}

export default function ReportPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [classes, setClasses] = useState<ClassSubject[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);

  const [activeTab, setActiveTab] = useState<"class" | "student">("class");

  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);

  const [classReport, setClassReport] = useState<any>(null);
  const [studentReport, setStudentReport] = useState<any>(null);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const showToast = (text: string, type: Toast["type"]) => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    const savedToken = getToken("TEACHER");
    if (!savedToken) {
      router.push("/login");
      return;
    }
    setToken(savedToken);
    loadClasses(savedToken);
  }, [router]);

  async function loadClasses(tok: string) {
    try {
      const data: ClassSubject[] = await authFetch("/api/teacher/classes", {}, tok);
      setClasses(data);
      if (data.length > 0) {
        const firstCid = data[0].class_id || data[0].school_class?.class_id || data[0].class_subject_id;
        setSelectedClassId(firstCid);
      }
    } catch (e: any) {
      showToast(e.message || "Failed to load classes", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (selectedClassId && token) {
      loadStudents(selectedClassId);
    }
  }, [selectedClassId, token]);

  async function loadStudents(classId: number) {
    try {
      const rosterData = await authFetch(`/api/teacher/classes/${classId}/roster`, {}, token);
      const studentList = rosterData.students || rosterData || [];
      const list = Array.isArray(studentList) ? studentList : [];
      setStudents(list);
      setSelectedStudentId(list.length > 0 ? list[0].student_id : null);
    } catch {
      setStudents([]);
      setSelectedStudentId(null);
    }
  }

  async function handleGenerateReport() {
    if (!selectedClassId) {
      showToast("Please select a class.", "error");
      return;
    }
    if (activeTab === "student" && !selectedStudentId) {
      showToast("Please select a student for the individual academic report.", "error");
      return;
    }

    setGenerating(true);
    try {
      if (activeTab === "class") {
        const data = await authFetch(`/api/teacher/reports/class/${selectedClassId}`, {}, token);
        setClassReport(data);
        setStudentReport(null);
        showToast("Class academic report generated!", "success");
      } else {
        const data = await authFetch(`/api/teacher/reports/student/${selectedStudentId}`, {}, token);
        setStudentReport(data);
        setClassReport(null);
        showToast("Student academic transcript generated!", "success");
      }
    } catch (e: any) {
      showToast(e.message || "Failed to generate report", "error");
    } finally {
      setGenerating(false);
    }
  }

  // Auto-generate when the selection changes so the report is always fresh
  useEffect(() => {
    if (!token || !selectedClassId) return;
    if (activeTab === "class") {
      handleGenerateReport();
    } else if (selectedStudentId) {
      handleGenerateReport();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClassId, selectedStudentId, activeTab]);

  function handlePrint() {
    window.print();
  }

  const selectedClass = classes.find(
    (c) => (c.class_id || c.school_class?.class_id || c.class_subject_id) === selectedClassId
  );
  const hasReport = activeTab === "class" ? !!classReport : !!studentReport;
  const classAvgNum = parseFloat(classReport?.class_average);
  const passRateNum = parseFloat(classReport?.pass_rate);
  const overallAvgNum = parseFloat(studentReport?.overall_average);
  const attPct = studentReport?.attendance_rate?.percentage;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-emerald-200 dark:border-slate-600 border-t-emerald-600 dark:border-t-emerald-400 rounded-full animate-spin" />
          <p className="text-slate-500 dark:text-slate-400 font-medium">Preparing academic reporting engine...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-6 right-6 z-50 flex items-center gap-3 rounded-xl border px-5 py-4 shadow-lg max-w-sm animate-in slide-in-from-right-4 duration-300 print:hidden ${
            toast.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-900/40 border-emerald-200 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300"
              : "bg-red-50 dark:bg-red-900/40 border-red-200 dark:border-red-700 text-red-800 dark:text-red-300"
          }`}
        >
          <span className="text-sm font-medium">{toast.text}</span>
        </div>
      )}

      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 p-6 sm:p-8 text-white shadow-lg">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-16 right-24 h-48 w-48 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider backdrop-blur">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Teacher Portal
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">Academic Reports</h1>
            <p className="mt-1 text-sm text-emerald-100/90">
              Class analytics, grade distributions, and printable student transcripts
            </p>
          </div>
          {hasReport && (
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-emerald-700 shadow-md transition hover:bg-emerald-50 print:hidden"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              Print / Save PDF
            </button>
          )}
        </div>
      </div>

      {/* Report type tabs */}
      <div className="grid grid-cols-2 gap-3 print:hidden">
        {([
          { id: "class", label: "Class Report", desc: "Whole-class analytics" },
          { id: "student", label: "Student Transcript", desc: "Individual report card" },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-2xl border p-4 text-left transition ${
              activeTab === tab.id
                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 ring-1 ring-emerald-500"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-emerald-300"
            }`}
          >
            <p className={`text-sm font-bold ${activeTab === tab.id ? "text-emerald-700 dark:text-emerald-400" : "text-slate-800 dark:text-slate-200"}`}>
              {tab.label}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{tab.desc}</p>
          </button>
        ))}
      </div>

      {/* Selection card */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 sm:p-6 shadow-sm print:hidden">
        <div className="grid gap-4 md:grid-cols-3 items-end">
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Class
            </label>
            <select
              value={selectedClassId || ""}
              onChange={(e) => setSelectedClassId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
            >
              {classes.map((cls) => {
                const cid = cls.class_id || cls.school_class?.class_id || cls.class_subject_id;
                return (
                  <option key={cid} value={cid}>
                    {cls.school_class?.class_name || "Class"} — {cls.subject?.subject_name || "Subject"}
                  </option>
                );
              })}
            </select>
          </div>

          {activeTab === "student" && (
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Student
              </label>
              <select
                value={selectedStudentId || ""}
                onChange={(e) => setSelectedStudentId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
              >
                {students.map((st) => (
                  <option key={st.student_id} value={st.student_id}>
                    {st.user?.full_name || st.full_name || "Student"} ({st.student_number || `ID: ${st.student_id}`})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateReport}
            className="w-full rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 transition shadow-md shadow-emerald-600/20 disabled:opacity-60"
          >
            {generating ? (
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                Generating...
              </span>
            ) : (
              "Refresh Report"
            )}
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-3">
          Reports update automatically when you change the selection. Use Print / Save PDF for an official copy.
        </p>
      </div>

      {/* Loading state for report */}
      {generating && !hasReport && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-16 flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
          <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Compiling report data…</p>
        </div>
      )}

      {/* ═══ CLASS REPORT ═══ */}
      {activeTab === "class" && classReport && (
        <div className="space-y-6">
          {/* Official letterhead (print-friendly) */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-emerald-700 to-teal-700 px-6 py-5 sm:px-8 text-white">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-200">
                Yekatit 25/67 Secondary School
              </p>
              <h2 className="mt-1 text-xl sm:text-2xl font-extrabold">Class Academic Summary Report</h2>
              <p className="text-sm text-emerald-100 mt-1">
                {classReport.class_name} · {classReport.subject_name}
              </p>
            </div>
            <div className="px-6 py-4 sm:px-8 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generated: {formatDisplayDate(classReport.generated_at || new Date())}
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Official Report
              </span>
            </div>

            {/* Stat cards */}
            <div className="grid gap-4 p-6 sm:grid-cols-3 sm:p-8">
              {[
                {
                  label: "Class Average",
                  value: isNaN(classAvgNum) ? classReport.class_average : `${classReport.class_average}%`,
                  sub: "Mean score across students",
                  bar: !isNaN(classAvgNum) ? classAvgNum : 0,
                },
                {
                  label: "Pass Rate",
                  value: isNaN(passRateNum) ? classReport.pass_rate : `${classReport.pass_rate}%`,
                  sub: "Students scoring 50%+",
                  bar: !isNaN(passRateNum) ? passRateNum : 0,
                },
                {
                  label: "Enrolled Students",
                  value: String(classReport.total_students ?? "—"),
                  sub: "Students in this class",
                  bar: null,
                },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30 p-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{s.label}</p>
                  <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">{s.value}</p>
                  <p className="mt-1 text-xs text-slate-400">{s.sub}</p>
                  {s.bar !== null && (
                    <div className="mt-3 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-600 overflow-hidden">
                      <div className={`h-full rounded-full ${scoreBarColor(s.bar)}`} style={{ width: `${Math.min(100, Math.max(4, s.bar))}%` }} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Top performers */}
          {classReport.top_performers?.length > 0 && (
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm p-6 sm:p-8">
              <h3 className="font-bold text-slate-900 dark:text-white">Top Performing Students</h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {classReport.top_performers.map((tp: any, i: number) => (
                  <div
                    key={i}
                    className={`flex items-center gap-3 rounded-2xl border p-4 ${
                      i === 0
                        ? "border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20"
                        : "border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30"
                    }`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                      i === 0
                        ? "bg-amber-400 text-amber-950"
                        : "bg-slate-200 text-slate-600 dark:bg-slate-600 dark:text-slate-200"
                    }`}>
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{tp.name}</p>
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{tp.average}%</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Subject performance */}
          {classReport.subject_performance?.length > 0 && (
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
              <div className="px-6 pt-6 sm:px-8">
                <h3 className="font-bold text-slate-900 dark:text-white">Subject Performance Distribution</h3>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-y border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/40 text-left">
                      <th className="px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Subject</th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Average</th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Highest</th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Lowest</th>
                      <th className="px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-1/3">Distribution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700 text-sm">
                    {classReport.subject_performance.map((sp: any, i: number) => {
                      const avg = parseFloat(sp.average);
                      return (
                        <tr key={i} className="hover:bg-slate-50/70 dark:hover:bg-slate-700/40 transition">
                          <td className="px-6 py-3.5 font-semibold text-slate-900 dark:text-white">{sp.subject}</td>
                          <td className="px-4 py-3.5 text-center">
                            <span className={`inline-flex rounded-lg px-2 py-0.5 text-xs font-extrabold ${letterBadgeColor(avg >= 90 ? "A" : avg >= 80 ? "B" : avg >= 70 ? "C" : avg >= 60 ? "D" : "F")}`}>
                              {sp.average}%
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-center font-semibold text-slate-700 dark:text-slate-300">{sp.highest}%</td>
                          <td className="px-4 py-3.5 text-center font-semibold text-slate-700 dark:text-slate-300">{sp.lowest}%</td>
                          <td className="px-6 py-3.5">
                            {!isNaN(avg) && (
                              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                                <div className={`h-full rounded-full ${scoreBarColor(avg)}`} style={{ width: `${Math.min(100, Math.max(3, avg))}%` }} />
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(!classReport.top_performers?.length && !classReport.subject_performance?.length) && (
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-dashed border-slate-300 dark:border-slate-600 p-12 text-center">
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                No graded submissions found for this class yet. Scores will appear here once assignments are graded.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ═══ STUDENT TRANSCRIPT ═══ */}
      {activeTab === "student" && studentReport && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
            {/* Letterhead */}
            <div className="bg-gradient-to-r from-emerald-700 to-teal-700 px-6 py-6 sm:px-8 text-white">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-200">
                Yekatit 25/67 Secondary School
              </p>
              <h2 className="mt-1 text-xl sm:text-2xl font-extrabold">Official Student Academic Transcript</h2>
              <div className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-sm text-emerald-100">
                <span>Student: <strong className="text-white">{studentReport.student_name || "—"}</strong></span>
                <span>ID: <strong className="font-mono text-white">{studentReport.student_number || `#${studentReport.student_id}`}</strong></span>
                <span>Class: <strong className="text-white">{studentReport.class_name || "—"}</strong></span>
              </div>
            </div>
            <div className="px-6 py-3 sm:px-8 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Date Issued: {formatDisplayDate(studentReport.generated_at || new Date())}
              </p>
              {studentReport.class_rank > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-900/30 px-3 py-1 text-[11px] font-bold text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  Class Rank: #{studentReport.class_rank}{studentReport.total_in_class ? ` / ${studentReport.total_in_class}` : ""}
                </span>
              )}
            </div>

            {/* Key indicators */}
            <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4 sm:p-8">
              <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30 p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Overall Average</p>
                <p className="mt-2 text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {isNaN(overallAvgNum) ? studentReport.overall_average : `${studentReport.overall_average}%`}
                </p>
                {!isNaN(overallAvgNum) && (
                  <div className="mt-3 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-600 overflow-hidden">
                    <div className={`h-full rounded-full ${scoreBarColor(overallAvgNum)}`} style={{ width: `${Math.min(100, Math.max(4, overallAvgNum))}%` }} />
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30 p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Attendance</p>
                <p className="mt-2 text-3xl font-extrabold text-blue-600 dark:text-blue-400">
                  {attPct !== null && attPct !== undefined ? `${attPct}%` : "—"}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {studentReport.attendance_rate
                    ? `${studentReport.attendance_rate.attended_days}/${studentReport.attendance_rate.total_days} days attended`
                    : "No records"}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30 p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Conduct</p>
                <p className="mt-2 text-3xl font-extrabold text-amber-500">
                  {studentReport.conduct?.grade || "—"}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {studentReport.conduct ? `Rating ${studentReport.conduct.rating}/5 · ${studentReport.conduct.term || ""} ${studentReport.conduct.academic_year || ""}` : "Not graded yet"}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30 p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Class Rank</p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                  {studentReport.class_rank > 0 ? `#${studentReport.class_rank}` : "—"}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {studentReport.total_in_class ? `of ${studentReport.total_in_class} students` : ""}
                </p>
              </div>
            </div>

            {/* Remarks */}
            {studentReport.remarks && (
              <div className="mx-6 mb-6 sm:mx-8 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-900/20 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Teacher's Remarks</p>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{studentReport.remarks}</p>
              </div>
            )}
          </div>

          {/* Subject grades */}
          {studentReport.subject_grades?.length > 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
              <div className="px-6 pt-6 sm:px-8">
                <h3 className="font-bold text-slate-900 dark:text-white">Coursework &amp; Subject Marks</h3>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-y border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/40 text-left">
                      <th className="px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Subject</th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Score</th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Grade</th>
                      <th className="px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700 text-sm">
                    {studentReport.subject_grades.map((g: any, i: number) => (
                      <tr key={i} className="hover:bg-slate-50/70 dark:hover:bg-slate-700/40 transition">
                        <td className="px-6 py-3.5 font-semibold text-slate-900 dark:text-white">{g.subject}</td>
                        <td className="px-4 py-3.5 text-center font-bold text-slate-900 dark:text-white">{g.score}</td>
                        <td className="px-4 py-3.5 text-center">
                          <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold ${letterBadgeColor(g.letter_grade || g.grade)}`}>
                            {g.letter_grade || g.grade || "—"}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-center">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            g.status === "PASS"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400"
                          }`}>
                            {g.status || "—"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-dashed border-slate-300 dark:border-slate-600 p-12 text-center">
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                No subject marks recorded for this student yet.
              </p>
            </div>
          )}

          {/* Attendance breakdown */}
          {studentReport.attendance_rate && (
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm p-6 sm:p-8">
              <h3 className="font-bold text-slate-900 dark:text-white">Attendance Record</h3>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  { label: "Present", value: studentReport.attendance_rate.present_days, cls: "text-emerald-600 dark:text-emerald-400" },
                  { label: "Absent", value: studentReport.attendance_rate.absent_days, cls: "text-rose-600 dark:text-rose-400" },
                  { label: "Late", value: studentReport.attendance_rate.late_days, cls: "text-amber-600 dark:text-amber-400" },
                  { label: "Excused", value: studentReport.attendance_rate.excused_days, cls: "text-blue-600 dark:text-blue-400" },
                  { label: "Total Days", value: studentReport.attendance_rate.total_days, cls: "text-slate-900 dark:text-white" },
                ].map((s) => (
                  <div key={s.label} className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30 p-4 text-center">
                    <p className={`text-2xl font-extrabold ${s.cls}`}>{s.value}</p>
                    <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{s.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Conduct */}
          {studentReport.conduct && (
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm p-6 sm:p-8">
              <h3 className="font-bold text-slate-900 dark:text-white">Conduct &amp; Behavior</h3>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <span className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-extrabold ${letterBadgeColor(studentReport.conduct.grade)}`}>
                  {studentReport.conduct.grade}
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Rating: {studentReport.conduct.rating}/5
                    {studentReport.conduct.term && (
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        ({studentReport.conduct.term} {studentReport.conduct.academic_year})
                      </span>
                    )}
                  </p>
                  {studentReport.conduct.comments && (
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{studentReport.conduct.comments}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Signature block for print */}
          <div className="grid gap-8 rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-6 sm:grid-cols-2 sm:p-8">
            <div>
              <div className="border-b border-slate-300 dark:border-slate-600 pb-8" />
              <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">Class Teacher</p>
              <p className="text-[11px] text-slate-400">Signature &amp; Date</p>
            </div>
            <div>
              <div className="border-b border-slate-300 dark:border-slate-600 pb-8" />
              <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">Department Head</p>
              <p className="text-[11px] text-slate-400">Signature &amp; Date</p>
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!generating && !hasReport && (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-600 bg-white/60 dark:bg-slate-800/60 p-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-200">
            {activeTab === "class" ? "Class report will appear here" : "Student transcript will appear here"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Select a {activeTab === "class" ? "class" : "student"} above — the report generates automatically.
          </p>
        </div>
      )}
    </div>
  );
}
