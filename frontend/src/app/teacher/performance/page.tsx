"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken } from "@/lib/auth";
import { authFetch } from "../shared";
import { useLanguage } from "@/contexts/LanguageContext";
import { teacherTranslations } from "@/translations/teacher";

export default function PerformancePage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = teacherTranslations[language];
  const fmt = (s: string, vars: Record<string, string | number>) =>
    Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{${k}}`, String(v)), s);
  const [token, setToken] = useState("");
  const [classes, setClasses] = useState<any[]>([]);
  const [selectedClass, setSelectedClass] = useState<number | null>(null);
  const [performanceData, setPerformanceData] = useState<any>(null);
  const [studentMarks, setStudentMarks] = useState<Record<number, { test: number; mid: number; final: number; assignment: number; other: number; total: number }>>({});
  const [loading, setLoading] = useState(true);
  const [riskFilter, setRiskFilter] = useState<"ALL" | "AT_RISK" | "AVERAGE" | "TOP">("ALL");

  useEffect(() => {
    const savedToken = getToken("TEACHER");
    if (!savedToken) {
      router.push("/login");
      return;
    }
    setToken(savedToken);
    loadClasses(savedToken);
  }, [router]);

  async function loadClasses(token: string) {
    try {
      const data = await authFetch("/api/teacher/classes", {}, token);
      setClasses(data);
      if (data.length > 0) {
        setSelectedClass(data[0].class_id);
      }
    } catch (e) { console.error(e); }
    setLoading(false);
  }

  async function loadPerformance() {
    if (!selectedClass) return;
    try {
      const data = await authFetch(`/api/teacher/grades/${selectedClass}`, {}, token);
      setPerformanceData(data);
      
      // Load student marks
      const marks: Record<number, { test: number; mid: number; final: number; assignment: number; other: number; total: number }> = {};
      if (data.student_marks && Array.isArray(data.student_marks)) {
        data.student_marks.forEach((markData: any) => {
          if (markData.student_id) {
            marks[markData.student_id] = {
              test: markData.marks?.TEST || 0,
              mid: markData.marks?.MID || 0,
              final: markData.marks?.FINAL || 0,
              assignment: markData.marks?.ASSIGNMENT || 0,
              other: markData.marks?.OTHER || 0,
              total: markData.total || 0
            };
          }
        });
      }
      setStudentMarks(marks);
    } catch (e) { console.error(e); }
  }

  useEffect(() => {
    if (selectedClass) {
      loadPerformance();
    }
  }, [selectedClass]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white">{t.loading}</div>;
  }

  const rawStudentList = performanceData?.student_marks || [];
  const evaluatedStudents = rawStudentList.map((markData: any) => {
    const marks = studentMarks[markData.student_id] || { test: 0, mid: 0, final: 0, assignment: 0, other: 0, total: 0 };
    const total = marks.total || 0;
    const average = total / 5;
    const letterGrade = average >= 90 ? 'A' : average >= 80 ? 'B' : average >= 70 ? 'C' : average >= 60 ? 'D' : 'F';
    const isAtRisk = total > 0 ? (average < 60 || letterGrade === 'D' || letterGrade === 'F') : false;
    const isTop = average >= 80;
    const isAverage = !isAtRisk && !isTop;
    const riskLevel = average < 50 ? "HIGH_RISK" : average < 60 ? "MEDIUM_RISK" : "ON_TRACK";
    return {
      ...markData,
      marks,
      total,
      average,
      letterGrade,
      isAtRisk,
      isTop,
      isAverage,
      riskLevel
    };
  });

  const atRiskStudents = evaluatedStudents.filter((s: any) => s.isAtRisk);

  const displayedStudents = evaluatedStudents.filter((s: any) => {
    if (riskFilter === "AT_RISK") return s.isAtRisk;
    if (riskFilter === "TOP") return s.isTop;
    if (riskFilter === "AVERAGE") return s.isAverage;
    return true;
  });

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-3 bg-navy-100 dark:bg-navy-900/30 rounded-xl">
              <svg className="w-6 h-6 text-navy-600 dark:text-navy-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-slate-900 dark:text-white">{t.performanceAnalytics}</h1>
              <p className="text-slate-600 dark:text-slate-300">{t.performanceSubtitle}</p>
            </div>
          </div>
        </div>
        
        {/* Class Selection Card */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none p-6 mb-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-orange-100 dark:bg-orange-900/30 rounded-lg">
              <svg className="w-5 h-5 text-orange-600 dark:text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">{t.selectClass}</label>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.chooseClassPerformance}</p>
            </div>
          </div>
          <select
            value={selectedClass || ''}
            onChange={(e) => setSelectedClass(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 transition"
          >
            {classes.map((cls: any) => (
              <option key={cls.class_subject_id} value={cls.class_id}>
                {cls.school_class?.class_name || cls.class_name} - {cls.subject?.subject_name || cls.subject}
              </option>
            ))}
          </select>
        </div>

        {/* Performance Metrics */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-6">
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none p-6 transition">
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-navy-100 dark:bg-navy-900/30 rounded-lg">
                <svg className="w-5 h-5 text-navy-600 dark:text-navy-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t.averageLabel}</span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.classAverage}</h3>
            <p className="text-3xl font-bold text-navy-600 dark:text-navy-400">{performanceData?.average_grade || performanceData?.average || "N/A"}</p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none p-6 transition">
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-orange-100 dark:bg-orange-900/30 rounded-lg">
                <svg className="w-5 h-5 text-orange-600 dark:text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                </svg>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t.topLabel}</span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.topPerformer}</h3>
            <p className="text-xl font-semibold text-orange-600 dark:text-orange-400 truncate">{performanceData?.top_student || "N/A"}</p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none p-6 transition">
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-red-100 dark:bg-red-900/30 rounded-lg">
                <svg className="w-5 h-5 text-red-600 dark:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t.alertLabel}</span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.atRiskStudents}</h3>
            <p className="text-3xl font-bold text-red-600 dark:text-red-400">{atRiskStudents.length}</p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none p-6 transition">
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                <svg className="w-5 h-5 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t.totalLabel}</span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.totalStudents}</h3>
            <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">{performanceData?.total_students || 0}</p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none p-6 transition">
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-orange-100 dark:bg-orange-900/30 rounded-lg">
                <svg className="w-5 h-5 text-orange-600 dark:text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t.rateLabel}</span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.passRate}</h3>
            <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">{performanceData?.pass_rate || "N/A"}%</p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none p-6 transition">
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-amber-100 dark:bg-amber-900/30 rounded-lg">
                <svg className="w-5 h-5 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t.gradedLabel}</span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.assignmentsGraded}</h3>
            <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">{performanceData?.assignments_graded || 0}</p>
          </div>
        </div>

        {/* At-Risk Students Early Intervention Alert */}
        {atRiskStudents.length > 0 && (
          <div className="bg-gradient-to-r from-red-50 to-orange-50 dark:from-red-950/40 dark:to-orange-950/30 border-2 border-red-200 dark:border-red-800 rounded-2xl p-6 shadow-none">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-900/50 flex items-center justify-center text-red-600 dark:text-red-400 font-bold">
                ⚠️
              </div>
              <div>
                <h2 className="text-lg font-bold text-red-900 dark:text-red-200">
                  {fmt(t.interventionAlert, { count: atRiskStudents.length })}
                </h2>
                <p className="text-xs text-red-700 dark:text-red-300">
                  {t.interventionDesc}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {atRiskStudents.map((st: any) => (
                <div
                  key={st.student_id}
                  className="bg-white dark:bg-slate-800 rounded-xl p-4 border border-red-200 dark:border-red-900/50 shadow-none flex items-start justify-between"
                >
                  <div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white">
                      {st.student?.user?.full_name || st.student?.full_name || `${t.student} #${st.student_id}`}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {st.student?.student_number || `${t.idLabel}: ${st.student_id}`}
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300">
                        {t.avgLabel}: {st.average.toFixed(1)}% ({st.letterGrade})
                      </span>
                      <span className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                        {st.average < 50 ? t.highRisk : t.moderateRisk}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => router.push("/teacher/messages")}
                    className="text-xs px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-900/30 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 font-semibold transition"
                    title={t.contactParentTitle}
                  >
                    {t.contactParent}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Student Marks Table */}
        {performanceData?.student_marks && (
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 dark:bg-purple-900/30 rounded-lg">
                  <svg className="w-5 h-5 text-purple-600 dark:text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t.studentPerformance}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.trackScoresDesc}</p>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-700/60 p-1 rounded-xl text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setRiskFilter("ALL")}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    riskFilter === "ALL"
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-none"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {t.all} ({evaluatedStudents.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRiskFilter("AT_RISK")}
                  className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
                    riskFilter === "AT_RISK"
                      ? "bg-red-600 text-white shadow-none"
                      : "text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                  }`}
                >
                  ⚠️ {t.atRisk} ({atRiskStudents.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRiskFilter("AVERAGE")}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    riskFilter === "AVERAGE"
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-none"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {t.averageLabel} ({evaluatedStudents.filter((s: any) => s.isAverage).length})
                </button>
                <button
                  type="button"
                  onClick={() => setRiskFilter("TOP")}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    riskFilter === "TOP"
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-none"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {t.topLabel} ({evaluatedStudents.filter((s: any) => s.isTop).length})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-700 border-b-2 border-slate-200 dark:border-slate-600">
                    <th className="text-left py-4 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 sticky left-0 bg-slate-50 dark:bg-slate-700 z-10">{t.student}</th>
                    <th className="text-center py-4 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 w-24">{t.testLabel}</th>
                    <th className="text-center py-4 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 w-24">{t.midLabel}</th>
                    <th className="text-center py-4 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 w-24">{t.finalLabel}</th>
                    <th className="text-center py-4 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 w-24">{t.assignmentLabel}</th>
                    <th className="text-center py-4 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 w-24">{t.otherLabel}</th>
                    <th className="text-center py-4 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 w-24">{t.totalLabel}</th>
                    <th className="text-center py-4 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 w-20">{t.grade}</th>
                    <th className="text-center py-4 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 w-28">{t.standingLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedStudents.map((markData: any) => {
                    const marks = markData.marks;
                    const total = markData.total;
                    const letterGrade = markData.letterGrade;
                    const gradeColor = markData.average >= 90 ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400' : markData.average >= 80 ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' : markData.average >= 70 ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400' : markData.average >= 60 ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400' : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400';

                    return (
                      <tr key={markData.student_id} className="border-b border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition">
                        <td className="py-4 px-4 sticky left-0 bg-white dark:bg-slate-800 z-10">
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-sm ${markData.isAtRisk ? 'bg-red-600' : 'bg-gradient-to-br from-purple-500 to-purple-600'}`}>
                              {(markData.student?.user?.full_name || markData.student?.full_name || "S").charAt(0)}
                            </div>
                            <div>
                              <p className="text-sm font-medium text-slate-900 dark:text-white">
                                {markData.student?.user?.full_name || markData.student?.full_name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">{markData.student?.student_number || `${t.idLabel}: ${markData.student_id}`}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4 text-center text-sm text-slate-600 dark:text-slate-400">{marks.test || 0}</td>
                        <td className="py-4 px-4 text-center text-sm text-slate-600 dark:text-slate-400">{marks.mid || 0}</td>
                        <td className="py-4 px-4 text-center text-sm text-slate-600 dark:text-slate-400">{marks.final || 0}</td>
                        <td className="py-4 px-4 text-center text-sm text-slate-600 dark:text-slate-400">{marks.assignment || 0}</td>
                        <td className="py-4 px-4 text-center text-sm text-slate-600 dark:text-slate-400">{marks.other || 0}</td>
                        <td className="py-4 px-4 text-center">
                          <span className={`font-semibold text-sm ${total > 0 ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>
                            {total > 0 ? total.toFixed(1) : '-'}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-center">
                          {total > 0 ? (
                            <span className={`rounded-lg px-3 py-1 text-xs font-semibold ${gradeColor}`}>
                              {letterGrade}
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">-</span>
                          )}
                        </td>
                        <td className="py-4 px-4 text-center">
                          {markData.isAtRisk ? (
                            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400">
                              ⚠️ {t.atRisk}
                            </span>
                          ) : markData.isTop ? (
                            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-400">
                              ★ {t.topLabel}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                              {t.onTrack}
                            </span>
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
      </div>
    </main>
  );
}
