"use client";

import { useEffect, useState } from "react";
import { PTSA_API_BASE as API_BASE } from "@/lib/api";
import { getAuthenticatedRole, getToken } from "@/lib/auth";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";

function ptsaFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const role = getAuthenticatedRole();
  const token = role ? getToken(role) : null;
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    (headers as Record<string, string>).Authorization = `Bearer ${token}`;
  }
  return fetch(`${API_BASE}${endpoint}`, { ...options, headers });
}

type GradeSummary = {
  class_id: number;
  class_name: string;
  grade_level: number | null;
  subject: string;
  average_grade: number;
  student_count: number;
};

type GradeDistribution = {
  class_id: number;
  class_name: string;
  grade_level: number | null;
  a_count: number;
  b_count: number;
  c_count: number;
  d_count: number;
  f_count: number;
};

type AttendanceSummary = {
  class_id: number;
  class_name: string;
  grade_level: number | null;
  attendance_rate: number;
  total_students: number;
};

type ConductSummary = {
  class_id: number;
  class_name: string;
  grade_level: number | null;
  excellent_count: number;
  good_count: number;
  needs_improvement_count: number;
};

type NationalExamResult = {
  exam_type: string;
  year: number;
  school_average: number;
  national_average: number | null;
  pass_rate: number;
};

type AcademicClass = {
  class_id: number;
  class_name: string;
  grade_level: number | null;
  academic_year: string;
};

type PerformanceTrend = {
  class_id: number;
  class_name: string;
  subject: string;
  year: number;
  average_score: number;
};

export default function AcademicPerformancePage() {
  const { language } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";
  const [gradeSummaries, setGradeSummaries] = useState<GradeSummary[]>([]);
  const [gradeDistributions, setGradeDistributions] = useState<GradeDistribution[]>([]);
  const [attendanceSummaries, setAttendanceSummaries] = useState<AttendanceSummary[]>([]);
  const [conductSummaries, setConductSummaries] = useState<ConductSummary[]>([]);
  const [nationalExamResults, setNationalExamResults] = useState<NationalExamResult[]>([]);
  const [performanceTrends, setPerformanceTrends] = useState<PerformanceTrend[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [classError, setClassError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadClasses() {
      try {
        const response = await ptsaFetch("/academic/classes");
        if (!response.ok) throw new Error(`Classes request failed (${response.status})`);
        const data: AcademicClass[] = await response.json();
        if (!cancelled) setClasses(data);
      } catch (loadError) {
        console.error("Error loading academic classes:", loadError);
        if (!cancelled) setClassError(t.academicClassError);
      }
    }

    void loadClasses();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadAcademicData() {
      setLoading(true);
      setError("");
      try {
        const classQuery = selectedClassId === null ? "" : `?class_id=${selectedClassId}`;
        const [gradesRes, distributionsRes, attendanceRes, conductRes, examsRes, trendsRes] = await Promise.all([
          ptsaFetch(`/academic/grade-summaries${classQuery}`),
          ptsaFetch(`/academic/grade-distributions${classQuery}`),
          ptsaFetch(`/academic/attendance-summaries${classQuery}`),
          ptsaFetch(`/academic/conduct-summaries${classQuery}`),
          ptsaFetch("/academic/national-exam-results"),
          ptsaFetch(`/academic/performance-trends${classQuery}`),
        ]);

        const responses = [gradesRes, distributionsRes, attendanceRes, conductRes, examsRes, trendsRes];
        const failedResponse = responses.find(response => !response.ok);
        if (failedResponse) throw new Error(`Academic data request failed (${failedResponse.status})`);

        const [grades, distributions, attendance, conduct, exams, trends] = await Promise.all(
          responses.map(response => response.json())
        );
        if (cancelled) return;
        setGradeSummaries(grades);
        setGradeDistributions(distributions);
        setAttendanceSummaries(attendance);
        setConductSummaries(conduct);
        setNationalExamResults(exams);
        setPerformanceTrends(trends);
      } catch (loadError) {
        console.error("Error loading academic data:", loadError);
        if (!cancelled) setError(t.academicDataError);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadAcademicData();
    return () => {
      cancelled = true;
    };
  }, [selectedClassId]);

  const selectedClass = classes.find(schoolClass => schoolClass.class_id === selectedClassId);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t.academicTitle}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {selectedClassId === null
              ? t.academicSubtitleAll
              : t.academicSubtitleClass.replace("{class}", selectedClass ? `${selectedClass.class_name} (${selectedClass.academic_year})` : t.academicSelectedClass)}
          </p>
        </div>
        <select
          value={selectedClassId ?? ""}
          onChange={(event) => setSelectedClassId(event.target.value === "" ? null : Number(event.target.value))}
          aria-label={t.academicFilterAria}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 focus:outline-none"
        >
          <option value="">{t.allClasses}</option>
          {classes.map((schoolClass) => (
            <option key={schoolClass.class_id} value={schoolClass.class_id}>
              {schoolClass.class_name} ({schoolClass.academic_year})
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500">{t.loadingAcademic}</div>
        </div>
      ) : error || classError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error || classError}
        </div>
      ) : (
        <>
          {/* Class and subject summary cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {gradeSummaries.map((summary) => (
              <div key={`${summary.class_id}-${summary.subject}`} className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    {summary.class_name}
                  </span>
                  <span className="text-xs text-slate-400">{t.studentsCount.replace("{count}", String(summary.student_count))}</span>
                </div>
                <p className="text-lg font-semibold text-slate-900">{summary.subject}</p>
                <p className="text-3xl font-bold text-teal-600 mt-2">{summary.average_grade?.toFixed(1) ?? t.na}%</p>
              </div>
            ))}
          </div>

          {/* Grade Distribution */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.gradeDistribution}</h2>
            <div className="space-y-4">
              {gradeDistributions.map((dist) => (
                <div key={dist.class_id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-900">{dist.class_name}</span>
                    <span className="text-sm text-slate-500">
                      {t.totalLabel}: {dist.a_count + dist.b_count + dist.c_count + dist.d_count + dist.f_count}
                    </span>
                  </div>
                  <div className="flex gap-2 h-8">
                    <div 
                      className="bg-emerald-500 rounded-l-lg flex items-center justify-center text-xs font-bold text-white"
                      style={{ width: `${(dist.a_count / (dist.a_count + dist.b_count + dist.c_count + dist.d_count + dist.f_count)) * 100}%` }}
                    >
                      A: {dist.a_count}
                    </div>
                    <div 
                      className="bg-blue-500 flex items-center justify-center text-xs font-bold text-white"
                      style={{ width: `${(dist.b_count / (dist.a_count + dist.b_count + dist.c_count + dist.d_count + dist.f_count)) * 100}%` }}
                    >
                      B: {dist.b_count}
                    </div>
                    <div 
                      className="bg-amber-500 flex items-center justify-center text-xs font-bold text-white"
                      style={{ width: `${(dist.c_count / (dist.a_count + dist.b_count + dist.c_count + dist.d_count + dist.f_count)) * 100}%` }}
                    >
                      C: {dist.c_count}
                    </div>
                    <div 
                      className="bg-orange-500 flex items-center justify-center text-xs font-bold text-white"
                      style={{ width: `${(dist.d_count / (dist.a_count + dist.b_count + dist.c_count + dist.d_count + dist.f_count)) * 100}%` }}
                    >
                      D: {dist.d_count}
                    </div>
                    <div 
                      className="bg-red-500 rounded-r-lg flex items-center justify-center text-xs font-bold text-white"
                      style={{ width: `${(dist.f_count / (dist.a_count + dist.b_count + dist.c_count + dist.d_count + dist.f_count)) * 100}%` }}
                    >
                      F: {dist.f_count}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Attendance Summary */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.attendanceSummary}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {attendanceSummaries.map((summary) => (
                <div key={summary.class_id} className="rounded-xl bg-slate-50 p-4 border border-slate-200">
                  <p className="text-sm font-medium text-slate-600">{summary.class_name}</p>
                  <p className="text-2xl font-bold text-slate-900 mt-2">{summary.attendance_rate?.toFixed(1) ?? t.na}%</p>
                  <p className="text-xs text-slate-500 mt-1">{t.studentsCount.replace("{count}", String(summary.total_students))}</p>
                  <div className="mt-3 h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${summary.attendance_rate}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Conduct Summary */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.conductSummary}</h2>
            <div className="space-y-4">
              {conductSummaries.map((summary) => (
                <div key={summary.class_id} className="rounded-xl bg-slate-50 p-4 border border-slate-200">
                  <div className="flex items-center justify-between mb-3">
                    <p className="font-medium text-slate-900">{summary.class_name}</p>
                    <div className="flex gap-4 text-sm">
                      <span className="text-emerald-600 font-medium">{t.excellent}: {summary.excellent_count}</span>
                      <span className="text-blue-600 font-medium">{t.good}: {summary.good_count}</span>
                      <span className="text-amber-600 font-medium">{t.needsImprovement}: {summary.needs_improvement_count}</span>
                    </div>
                  </div>
                  <div className="flex gap-2 h-6">
                    <div 
                      className="bg-emerald-500 rounded-l-lg flex items-center justify-center text-xs font-bold text-white"
                      style={{ width: `${(summary.excellent_count / (summary.excellent_count + summary.good_count + summary.needs_improvement_count)) * 100}%` }}
                    >
                      Excellent
                    </div>
                    <div 
                      className="bg-blue-500 flex items-center justify-center text-xs font-bold text-white"
                      style={{ width: `${(summary.good_count / (summary.excellent_count + summary.good_count + summary.needs_improvement_count)) * 100}%` }}
                    >
                      Good
                    </div>
                    <div 
                      className="bg-amber-500 rounded-r-lg flex items-center justify-center text-xs font-bold text-white"
                      style={{ width: `${(summary.needs_improvement_count / (summary.excellent_count + summary.good_count + summary.needs_improvement_count)) * 100}%` }}
                    >
                      Needs Improvement
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* National Exam Results */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.nationalExamResults}</h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.examType}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.yearLabel}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.schoolAverage}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.nationalAverage}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.passRate}</th>
                  </tr>
                </thead>
                <tbody>
                  {nationalExamResults.map((result) => (
                    <tr key={`${result.exam_type}-${result.year}`} className="border-b border-slate-100">
                      <td className="py-3 px-4 text-sm text-slate-900">{result.exam_type}</td>
                      <td className="py-3 px-4 text-sm text-slate-600">{result.year}</td>
                      <td className="py-3 px-4 text-sm font-medium text-teal-600">{result.school_average?.toFixed(1) ?? t.na}%</td>
                      <td className="py-3 px-4 text-sm text-slate-600">
                        {result.national_average === null ? t.na : `${result.national_average.toFixed(1)}%`}
                      </td>
                      <td className="py-3 px-4 text-sm font-medium text-emerald-600">{result.pass_rate?.toFixed(1) ?? t.na}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Performance Trends */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.performanceTrends}</h2>
            <div className="space-y-4">
              {Object.entries(
                performanceTrends.reduce((acc: Record<string, PerformanceTrend[]>, trend: PerformanceTrend) => {
                  const key = `${trend.class_name} - ${trend.subject}`;
                  if (!acc[key]) acc[key] = [];
                  acc[key].push(trend);
                  return acc;
                }, {})
              ).map(([subject, trends]: [string, PerformanceTrend[]]) => (
                <div key={subject} className="rounded-xl bg-slate-50 p-4 border border-slate-200">
                  <p className="font-medium text-slate-900 mb-3">{subject}</p>
                  <div className="space-y-2">
                    {trends.map((trend) => (
                      <div key={`${trend.class_id}-${trend.subject}-${trend.year}`} className="flex items-center gap-4">
                        <span className="w-16 text-sm text-slate-600">{trend.year}</span>
                        <div className="flex-1 h-6 bg-slate-200 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-gradient-to-r from-teal-400 to-teal-600 rounded-full flex items-center justify-end pr-2 transition-all"
                            style={{ width: `${trend.average_score ?? 0}%` }}
                          >
                          <span className="text-xs font-bold text-white">{trend.average_score?.toFixed(1) ?? t.na}%</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
