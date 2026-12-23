"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken } from "@/lib/auth";
import { authFetch, formatDisplayDate, Toast } from "../shared";
import { useLanguage } from "@/contexts/LanguageContext";
import { teacherTranslations } from "@/translations/teacher";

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
    case "A": return "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300";
    case "B": return "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300";
    case "C": return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";
    case "D": return "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300";
    default: return "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300";
  }
}

function scoreBarColor(pct: number) {
  if (pct >= 80) return "bg-orange-500";
  if (pct >= 65) return "bg-blue-500";
  if (pct >= 50) return "bg-amber-500";
  return "bg-rose-500";
}

export default function ReportPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = teacherTranslations[language];
  const fmt = (s: string, vars: Record<string, string | number>) =>
    Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{${k}}`, String(v)), s);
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
      showToast(e.message || t.errLoadClasses, "error");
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
      showToast(t.errSelectClass, "error");
      return;
    }
    if (activeTab === "student" && !selectedStudentId) {
      showToast(t.errSelectStudent, "error");
      return;
    }

    setGenerating(true);
    try {
      if (activeTab === "class") {
        const data = await authFetch(`/api/teacher/reports/class/${selectedClassId}`, {}, token);
        setClassReport(data);
        setStudentReport(null);
        showToast(t.classReportGenerated, "success");
      } else {
        const data = await authFetch(`/api/teacher/reports/student/${selectedStudentId}`, {}, token);
        setStudentReport(data);
        setClassReport(null);
        showToast(t.studentTranscriptGenerated, "success");
      }
    } catch (e: any) {
      showToast(e.message || t.errGenerateReport, "error");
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
          <div className="w-12 h-12 border-4 border-orange-200 dark:border-slate-600 border-t-orange-600 dark:border-t-orange-400 rounded-full animate-spin" />
          <p className="text-slate-500 dark:text-slate-400 font-medium">{t.preparingReport}</p>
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
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-none dark:border-slate-700 dark:bg-slate-800 sm:p-8">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-orange-100/70 blur-2xl dark:bg-orange-900/20" />
        <div className="absolute -bottom-16 right-24 h-48 w-48 rounded-full bg-amber-100/70 blur-3xl dark:bg-amber-900/20" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 border border-orange-200 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-orange-700 dark:bg-orange-900/30 dark:border-orange-800 dark:text-orange-300">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              {t.teacherPortal}
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">{t.academicReports}</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t.academicReportsSubtitle}
            </p>
          </div>
          {hasReport && (
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow-none transition hover:bg-orange-700 print:hidden"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              {t.printSavePdf}
            </button>
          )}
        </div>
      </div>

      {/* Report type tabs */}
      <div className="grid grid-cols-2 gap-3 print:hidden">
        {([
          { id: "class", label: t.classReport, desc: t.classReportDesc },
          { id: "student", label: t.studentTranscript, desc: t.studentTranscriptDesc },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-2xl border p-4 text-left transition ${
              activeTab === tab.id
                ? "border-orange-500 bg-orange-50 dark:bg-orange-900/20 ring-1 ring-orange-500"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-orange-300"
            }`}
          >
            <p className={`text-sm font-bold ${activeTab === tab.id ? "text-orange-700 dark:text-orange-400" : "text-slate-800 dark:text-slate-200"}`}>
              {tab.label}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{tab.desc}</p>
          </button>
        ))}
      </div>

      {/* Selection card */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 sm:p-6 shadow-none print:hidden">
        <div className="grid gap-4 md:grid-cols-3 items-end">
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {t.classLabel}
            </label>
            <select
              value={selectedClassId || ""}
              onChange={(e) => setSelectedClassId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 transition"
            >
              {classes.map((cls) => {
                const cid = cls.class_id || cls.school_class?.class_id || cls.class_subject_id;
                return (
                  <option key={cid} value={cid}>
                    {cls.school_class?.class_name || t.classLabel} — {cls.subject?.subject_name || t.subjectLabel}
                  </option>
                );
              })}
            </select>
          </div>

          {activeTab === "student" && (
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {t.student}
              </label>
              <select
                value={selectedStudentId || ""}
                onChange={(e) => setSelectedStudentId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 transition"
              >
                {students.map((st) => (
                  <option key={st.student_id} value={st.student_id}>
                    {st.user?.full_name || st.full_name || t.student} ({st.student_number || `${t.idLabel}: ${st.student_id}`})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateReport}
            className="w-full rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white hover:bg-orange-700 transition shadow-none shadow-orange-600/20 disabled:opacity-60"
          >
            {generating ? (
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                {t.generating}
              </span>
            ) : (
              t.refreshReport
            )}
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-3">
          {t.reportsAutoNote}
        </p>
      </div>

      {/* Loading state for report */}
      {generating && !hasReport && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-16 flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin" />
          <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">{t.compilingReport}</p>
        </div>
      )}

      {/* ═══ CLASS REPORT ═══ */}
      {activeTab === "class" && classReport && (
        <div className="space-y-6">
          {/* Official letterhead (print-friendly) */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-none overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-700/60 px-6 py-5 sm:px-8 border-b border-slate-200 dark:border-slate-600">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
                {t.schoolName}
              </p>
              <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">{t.classAcademicSummary}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                {classReport.class_name} · {classReport.subject_name}
              </p>
            </div>
            <div className="px-6 py-4 sm:px-8 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.generatedLabel} {formatDisplayDate(classReport.generated_at || new Date())}
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-orange-900/30 px-3 py-1 text-[11px] font-bold text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-800">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                {t.officialReport}
              </span>
            </div>

            {/* Stat cards */}
            <div className="grid gap-4 p-6 sm:grid-cols-3 sm:p-8">
              {[
                {
                  label: t.classAverage,
                  value: isNaN(classAvgNum) ? classReport.class_average : `${classReport.class_average}%`,
                  sub: t.meanScoreSub,
                  bar: !isNaN(classAvgNum) ? classAvgNum : 0,
                },
                {
                  label: t.passRate,
                  value: isNaN(passRateNum) ? classReport.pass_rate : `${classReport.pass_rate}%`,
                  sub: t.passRateSub,
                  bar: !isNaN(passRateNum) ? passRateNum : 0,
                },
                {
                  label: t.enrolledStudents,
                  value: String(classReport.total_students ?? "—"),
                  sub: t.enrolledStudentsSub,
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
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-none p-6 sm:p-8">
              <h3 className="font-bold text-slate-900 dark:text-white">{t.topPerformers}</h3>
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
                      <p className="text-xs font-bold text-orange-600 dark:text-orange-400">{tp.average}%</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Subject performance */}
          {classReport.subject_performance?.length > 0 && (
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-none overflow-hidden">
              <div className="px-6 pt-6 sm:px-8">
                <h3 className="font-bold text-slate-900 dark:text-white">{t.subjectPerformanceDistribution}</h3>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-y border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/40 text-left">
                      <th className="px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.subjectLabel}</th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">{t.averageLabel}</th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">{t.highestLabel}</th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">{t.lowestLabel}</th>
                      <th className="px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-1/3">{t.distributionLabel}</th>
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
                {t.noGradedSubmissions}
              </p>
            </div>
          )}
        </div>
      )}

      {/* ═══ STUDENT TRANSCRIPT ═══ */}
      {activeTab === "student" && studentReport && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-none overflow-hidden">
            {/* Letterhead */}
            <div className="bg-slate-50 dark:bg-slate-700/60 px-6 py-6 sm:px-8 border-b border-slate-200 dark:border-slate-600">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
                {t.schoolName}
              </p>
              <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">{t.officialStudentTranscript}</h2>
              <div className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                <span>{t.student}: <strong className="text-slate-900 dark:text-white">{studentReport.student_name || "—"}</strong></span>
                <span>{t.idLabel}: <strong className="font-mono text-slate-900 dark:text-white">{studentReport.student_number || `#${studentReport.student_id}`}</strong></span>
                <span>{t.classLabel}: <strong className="text-slate-900 dark:text-white">{studentReport.class_name || "—"}</strong></span>
              </div>
            </div>
            <div className="px-6 py-3 sm:px-8 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.dateIssued} {formatDisplayDate(studentReport.generated_at || new Date())}
              </p>
              {studentReport.class_rank > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-900/30 px-3 py-1 text-[11px] font-bold text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  {t.classRank}: #{studentReport.class_rank}{studentReport.total_in_class ? ` / ${studentReport.total_in_class}` : ""}
                </span>
              )}
            </div>

            {/* Key indicators */}
            <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4 sm:p-8">
              <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30 p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.overallAverage}</p>
                <p className="mt-2 text-3xl font-extrabold text-orange-600 dark:text-orange-400">
                  {isNaN(overallAvgNum) ? studentReport.overall_average : `${studentReport.overall_average}%`}
                </p>
                {!isNaN(overallAvgNum) && (
                  <div className="mt-3 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-600 overflow-hidden">
                    <div className={`h-full rounded-full ${scoreBarColor(overallAvgNum)}`} style={{ width: `${Math.min(100, Math.max(4, overallAvgNum))}%` }} />
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30 p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.attendance}</p>
                <p className="mt-2 text-3xl font-extrabold text-blue-600 dark:text-blue-400">
                  {attPct !== null && attPct !== undefined ? `${attPct}%` : "—"}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {studentReport.attendance_rate
                    ? fmt(t.attendanceDaysSub, { attended: studentReport.attendance_rate.attended_days, total: studentReport.attendance_rate.total_days })
                    : t.noRecords}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30 p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.conduct}</p>
                <p className="mt-2 text-3xl font-extrabold text-amber-500">
                  {studentReport.conduct?.grade || "—"}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {studentReport.conduct ? `${fmt(t.conductRatingSub, { rating: studentReport.conduct.rating })} · ${studentReport.conduct.term || ""} ${studentReport.conduct.academic_year || ""}` : t.notGradedYet}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30 p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.classRank}</p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                  {studentReport.class_rank > 0 ? `#${studentReport.class_rank}` : "—"}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {studentReport.total_in_class ? fmt(t.ofStudents, { count: studentReport.total_in_class }) : ""}
                </p>
              </div>
            </div>

            {/* Remarks */}
            {studentReport.remarks && (
              <div className="mx-6 mb-6 sm:mx-8 rounded-2xl border border-orange-200 dark:border-orange-800 bg-orange-50/70 dark:bg-orange-900/20 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-orange-700 dark:text-orange-400">{t.teachersRemarks}</p>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{studentReport.remarks}</p>
              </div>
            )}
          </div>

          {/* Subject grades */}
          {studentReport.subject_grades?.length > 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-none overflow-hidden">
              <div className="px-6 pt-6 sm:px-8">
                <h3 className="font-bold text-slate-900 dark:text-white">{t.courseworkSubjectMarks}</h3>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-y border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/40 text-left">
                      <th className="px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.subjectLabel}</th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">{t.score}</th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">{t.grade}</th>
                      <th className="px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">{t.resultLabel}</th>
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
                              ? "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400"
                          }`}>
                            {g.status === "PASS" ? t.passStatus : g.status === "FAIL" ? t.failStatus : g.status || "—"}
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
                {t.noSubjectMarks}
              </p>
            </div>
          )}

          {/* Attendance breakdown */}
          {studentReport.attendance_rate && (
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-none p-6 sm:p-8">
              <h3 className="font-bold text-slate-900 dark:text-white">{t.attendanceRecord}</h3>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  { label: t.present, value: studentReport.attendance_rate.present_days, cls: "text-orange-600 dark:text-orange-400" },
                  { label: t.absent, value: studentReport.attendance_rate.absent_days, cls: "text-rose-600 dark:text-rose-400" },
                  { label: t.late, value: studentReport.attendance_rate.late_days, cls: "text-amber-600 dark:text-amber-400" },
                  { label: t.excused, value: studentReport.attendance_rate.excused_days, cls: "text-blue-600 dark:text-blue-400" },
                  { label: t.totalDays, value: studentReport.attendance_rate.total_days, cls: "text-slate-900 dark:text-white" },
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
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-none p-6 sm:p-8">
              <h3 className="font-bold text-slate-900 dark:text-white">{t.conductBehavior}</h3>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <span className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-extrabold ${letterBadgeColor(studentReport.conduct.grade)}`}>
                  {studentReport.conduct.grade}
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t.ratingLabel} {studentReport.conduct.rating}/5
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
              <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">{t.classTeacher}</p>
              <p className="text-[11px] text-slate-400">{t.signatureDate}</p>
            </div>
            <div>
              <div className="border-b border-slate-300 dark:border-slate-600 pb-8" />
              <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">{t.departmentHead}</p>
              <p className="text-[11px] text-slate-400">{t.signatureDate}</p>
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!generating && !hasReport && (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-600 bg-white/60 dark:bg-slate-800/60 p-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-200">
            {activeTab === "class" ? t.classReportAppear : t.studentTranscriptAppear}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {fmt(t.selectReportItem, { item: activeTab === "class" ? t.classLabel.toLowerCase() : t.student.toLowerCase() })}
          </p>
        </div>
      )}
    </div>
  );
}
