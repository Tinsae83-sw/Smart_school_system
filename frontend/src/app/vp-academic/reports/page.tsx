"use client";

import React, { useEffect, useState } from "react";
import { vpAcademicApi } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAcademicTranslations } from "@/translations/vp-academic";
import { v, validateForm, validateField, type Validator } from "@/lib/validation";

const REPORT_TYPES = ["academic_performance", "attendance_report", "grade_distribution", "subject_performance"] as const;

const reportValidators: Record<string, Validator[]> = {
  report_type: [v.required("Report type"), v.enum(REPORT_TYPES, "Report type")],
  grade_level: [v.enum(["", "9", "10", "11", "12"], "Grade level")],
  start_date: [v.date("Start date")],
  end_date: [v.date("End date"), v.dateAfter("start_date", "End date", "End date cannot be earlier than start date.")],
};

type GradeData = {
  student_id: number;
  student_name: string;
  class_name: string;
  subject_name: string;
  assessment_type?: string;
  score: number;
  letter_grade: string;
};

type ClassPerformanceData = {
  class_name: string;
  average_grade: number;
  attendance_rate: number;
  total_students: number;
  top_performing_subject: string;
  needs_improvement_subject: string;
};

type AttendanceSummary = {
  total_records: number;
  present: number;
  absent: number;
  late: number;
  attendance_rate: number;
  date_range?: { start: string; end: string };
};

type AtRiskStudent = {
  student_id: number;
  student_name: string;
  class_name: string;
  risk_level: string;
  average_grade: number;
  attendance_rate: number;
};

type SavedReport = {
  report_id: number;
  title: string;
  report_type: string;
  generated_at: string;
};

export default function ReportsPage() {
  const { language } = useLanguage();
  const t = vpAcademicTranslations[language];
  const [activeTab, setActiveTab] = useState<"grades" | "classes" | "attendance" | "at-risk" | "saved">("grades");
  const [grades, setGrades] = useState<GradeData[]>([]);
  const [classPerformance, setClassPerformance] = useState<ClassPerformanceData[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<AttendanceSummary | null>(null);
  const [atRiskStudents, setAtRiskStudents] = useState<AtRiskStudent[]>([]);
  const [savedReports, setSavedReports] = useState<SavedReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [modalError, setModalError] = useState("");
  const [paramErrors, setParamErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [reportType, setReportType] = useState("academic_performance");
  const [reportParams, setReportParams] = useState({
    grade_level: "",
    start_date: "",
    end_date: "",
  });
  const [selectedTranscript, setSelectedTranscript] = useState<any | null>(null);

  async function fetchAllReportsData() {
    setLoading(true);
    try {
      const [studGradesRes, classPerfRes, attRes, riskRes, overviewRes] = await Promise.all([
        vpAcademicApi.get("/academic/student-grades"),
        vpAcademicApi.get("/academic/grades"),
        vpAcademicApi.get("/academic/attendance"),
        vpAcademicApi.get("/academic/at-risk"),
        vpAcademicApi.get("/reports"),
      ]);

      if (studGradesRes.ok) {
        const gData = await studGradesRes.json();
        setGrades(Array.isArray(gData) ? gData : []);
      }
      if (classPerfRes.ok) {
        const cData = await classPerfRes.json();
        setClassPerformance(Array.isArray(cData) ? cData : []);
      }
      if (attRes.ok) {
        setAttendanceSummary(await attRes.json());
      }
      if (riskRes.ok) {
        const data = await riskRes.json();
        const gradeList: any[] = Array.isArray(data) ? data : data.at_risk_by_grade ?? [];
        const attList: any[] = Array.isArray(data) ? [] : data.at_risk_by_attendance ?? [];
        const combined = [...gradeList, ...attList];
        const deduped = new Map<number, AtRiskStudent>();
        combined.forEach((s: any) => {
          const sid = s.student_id || s.student?.student_id || 0;
          if (!sid) return;
          const avgGrade = s.average_grade !== undefined ? Number(s.average_grade) : Number(s.student?.average_grade || 0);
          const attRate = s.attendance_rate !== undefined ? Number(s.attendance_rate) : Number(s.student?.attendance_rate || 0);
          let riskLevel = "LOW";
          if (s.risk_factor === "POOR_ATTENDANCE" || avgGrade < 60 || attRate < 80) riskLevel = "HIGH";
          else if (s.risk_factor === "LOW_GRADES" || avgGrade < 70 || attRate < 85) riskLevel = "MEDIUM";
          deduped.set(sid, {
            student_id: sid,
            student_name: s.student_name || s.student?.user?.full_name || "Unknown",
            class_name: s.class_name || s.student?.current_class?.class_name || "Unassigned",
            risk_level: riskLevel,
            average_grade: avgGrade,
            attendance_rate: attRate,
          });
        });
        setAtRiskStudents(Array.from(deduped.values()));
      }
      if (overviewRes.ok) {
        const ov = await overviewRes.json();
        setSavedReports(Array.isArray(ov.reports) ? ov.reports : []);
      }
    } catch (error) {
      console.error(error);
      setStatusMessage({ type: "error", message: "Failed to load academic reports." });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchAllReportsData();
  }, []);

  function handleParamBlur(field: string) {
    const values = { ...reportParams, report_type: reportType };
    const message = validateField(values[field as keyof typeof values], reportValidators[field], values as unknown as Record<string, unknown>);
    setParamErrors((prev) => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }

  async function handleGenerateReport(e: React.FormEvent) {
    e.preventDefault();
    setModalError("");
    const values = { ...reportParams, report_type: reportType };
    const validation = validateForm(values as unknown as Record<string, unknown>, reportValidators);
    setParamErrors(validation.errors);
    if (!validation.isValid) {
      setModalError(Object.values(validation.errors)[0]);
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await vpAcademicApi.post("/academic/reports", {
        report_type: reportType,
        grade_level: reportParams.grade_level || undefined,
        start_date: reportParams.start_date || undefined,
        end_date: reportParams.end_date || undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(data.error || "Failed to generate report.");
        return;
      }
      setShowGenerateModal(false);
      setParamErrors({});
      setStatusMessage({ type: "success", message: `${t.reportGenerated} (${data.title || reportType})` });
      await fetchAllReportsData();
      setActiveTab("saved");
    } catch {
      setModalError("Failed to generate report.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGenerateTranscript(studentId: number) {
    if (!studentId) return;
    try {
      const res = await vpAcademicApi.post("/academic/transcripts", { student_id: studentId });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMessage({ type: "error", message: data.error || t.failedGenerateTranscript });
        return;
      }
      setSelectedTranscript(data);
      setStatusMessage({ type: "success", message: t.transcriptGenerated });
    } catch {
      setStatusMessage({ type: "error", message: t.failedGenerateTranscript });
    }
  }

  function handleExportGradesCsv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [
      "Student,Class,Subject,Assessment Type,Score,Letter Grade",
      ...filteredGrades.map((g) =>
        [g.student_name, g.class_name, g.subject_name, g.assessment_type || "MARK", g.score, g.letter_grade].map(esc).join(",")
      ),
    ].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `academic_grades_report_${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const filteredGrades = grades.filter((g) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      g.student_name.toLowerCase().includes(q) ||
      g.class_name.toLowerCase().includes(q) ||
      g.subject_name.toLowerCase().includes(q)
    );
  });

  const avgScoreOverall =
    grades.length > 0 ? (grades.reduce((s, g) => s + Number(g.score || 0), 0) / grades.length).toFixed(1) : "0.0";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-slate-900 dark:text-white">{t.academicReportsTitle}</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{t.viewGenerateReports}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportGradesCsv}
            className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
          >
            Export Grades CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setModalError("");
              setParamErrors({});
              setShowGenerateModal(true);
            }}
            className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            + {t.generateReport}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`rounded-xl px-4 py-2.5 text-sm border ${
            statusMessage.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800"
              : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800"
          }`}
        >
          {statusMessage.message}
        </div>
      )}

      {/* Consistent Summary Metrics */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
          <p className="text-xs text-slate-500">Recorded Grade Entries</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">{grades.length}</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
          <p className="text-xs text-slate-500">School-Wide Average Score</p>
          <p className="text-xl font-bold text-teal-700 dark:text-teal-300 mt-1">{avgScoreOverall}%</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
          <p className="text-xs text-slate-500">Attendance Rate</p>
          <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{attendanceSummary?.attendance_rate ?? 0}%</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
          <p className="text-xs text-slate-500">{t.atRiskStudents}</p>
          <p className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1">{atRiskStudents.length}</p>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 p-1 border border-slate-200 dark:border-slate-700">
          {[
            { key: "grades" as const, label: `${t.schoolWideGrades} (${grades.length})` },
            { key: "classes" as const, label: `Class Performance (${classPerformance.length})` },
            { key: "attendance" as const, label: t.attendanceSummary },
            { key: "at-risk" as const, label: `${t.atRiskStudents} (${atRiskStudents.length})` },
            { key: "saved" as const, label: `Saved Reports (${savedReports.length})` },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === tab.key
                  ? "bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "grades" && (
          <input
            type="text"
            placeholder="Filter by student, class, subject..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs w-64"
          />
        )}
      </div>

      {loading ? (
        <div className="rounded-xl bg-white dark:bg-slate-800 p-8 text-center text-sm text-slate-500 border border-slate-200 dark:border-slate-700">
          Loading consistent academic data...
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
          {activeTab === "grades" && (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-slate-50 dark:bg-slate-700/70">
                  <tr className="text-left">
                    <th className="px-5">{t.studentLabel}</th>
                    <th className="px-5">{t.classLabel}</th>
                    <th className="px-5">{t.subjectLabel}</th>
                    <th className="px-5">Type</th>
                    <th className="px-5">{t.score}</th>
                    <th className="px-5">{t.letterGrade}</th>
                    <th className="px-5 text-right">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {filteredGrades.length > 0 ? (
                    filteredGrades.map((grade, index) => (
                      <tr key={`${grade.student_id}-${grade.subject_name}-${index}`}>
                        <td className="px-5 text-sm font-semibold text-slate-900 dark:text-white">{grade.student_name}</td>
                        <td className="px-5 text-xs text-slate-500 dark:text-slate-300">{grade.class_name}</td>
                        <td className="px-5 text-xs text-slate-600 dark:text-slate-300">{grade.subject_name}</td>
                        <td className="px-5 text-xs text-slate-400">{grade.assessment_type || "MARK"}</td>
                        <td className="px-5 text-sm font-bold text-slate-900 dark:text-white">{grade.score}</td>
                        <td className="px-5">
                          <span className="inline-flex items-center rounded-full bg-teal-50 dark:bg-teal-900/30 border border-teal-200 dark:border-teal-800 px-2.5 py-0.5 text-xs font-semibold text-teal-700 dark:text-teal-300">
                            {grade.letter_grade}
                          </span>
                        </td>
                        <td className="px-5 text-right">
                          <button
                            onClick={() => handleGenerateTranscript(grade.student_id)}
                            className="rounded-lg border border-slate-200 dark:border-slate-600 px-2.5 py-1 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-slate-50"
                          >
                            Transcript
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-400">
                        No grades found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "classes" && (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-slate-50 dark:bg-slate-700/70">
                  <tr className="text-left">
                    <th className="px-5">Class</th>
                    <th className="px-5">Students</th>
                    <th className="px-5">Average Grade</th>
                    <th className="px-5">Attendance Rate</th>
                    <th className="px-5">Top Subject</th>
                    <th className="px-5">Needs Support</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {classPerformance.length > 0 ? (
                    classPerformance.map((cp) => (
                      <tr key={cp.class_name}>
                        <td className="px-5 text-sm font-semibold">{cp.class_name}</td>
                        <td className="px-5 text-xs">{cp.total_students}</td>
                        <td className="px-5 text-sm font-bold text-teal-700 dark:text-teal-300">{cp.average_grade}%</td>
                        <td className="px-5 text-xs font-medium">{cp.attendance_rate}%</td>
                        <td className="px-5 text-xs text-emerald-700 dark:text-emerald-300">{cp.top_performing_subject}</td>
                        <td className="px-5 text-xs text-rose-600 dark:text-rose-400">{cp.needs_improvement_subject}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">
                        No class performance aggregates available yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "attendance" && (
            <div className="p-6">
              {attendanceSummary ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-700/40 p-4">
                    <p className="text-xs text-slate-500">Total Records</p>
                    <p className="text-2xl font-bold mt-1">{attendanceSummary.total_records}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-4">
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">Present</p>
                    <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">{attendanceSummary.present}</p>
                  </div>
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-900/20 p-4">
                    <p className="text-xs text-rose-700 dark:text-rose-300">Absent</p>
                    <p className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-1">{attendanceSummary.absent}</p>
                  </div>
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 p-4">
                    <p className="text-xs text-amber-700 dark:text-amber-300">Late</p>
                    <p className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1">{attendanceSummary.late}</p>
                  </div>
                  <div className="rounded-xl bg-teal-50 dark:bg-teal-900/20 p-4">
                    <p className="text-xs text-teal-700 dark:text-teal-300">Overall Rate</p>
                    <p className="text-2xl font-bold text-teal-700 dark:text-teal-300 mt-1">{attendanceSummary.attendance_rate}%</p>
                  </div>
                </div>
              ) : (
                <p className="text-center text-sm text-slate-400 py-8">{t.noAttendanceData}</p>
              )}
            </div>
          )}

          {activeTab === "at-risk" && (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-slate-50 dark:bg-slate-700/70">
                  <tr className="text-left">
                    <th className="px-5">{t.studentLabel}</th>
                    <th className="px-5">{t.classLabel}</th>
                    <th className="px-5">{t.averageGrade}</th>
                    <th className="px-5">{t.attendanceRateLabel}</th>
                    <th className="px-5">{t.riskLevel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {atRiskStudents.length > 0 ? (
                    atRiskStudents.map((student) => (
                      <tr key={student.student_id}>
                        <td className="px-5 text-sm font-semibold">{student.student_name}</td>
                        <td className="px-5 text-xs text-slate-500">{student.class_name}</td>
                        <td className="px-5 text-sm font-bold">{student.average_grade.toFixed(1)}%</td>
                        <td className="px-5 text-xs">{student.attendance_rate.toFixed(1)}%</td>
                        <td className="px-5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              student.risk_level === "HIGH"
                                ? "bg-rose-50 text-rose-700"
                                : student.risk_level === "MEDIUM"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {student.risk_level}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-400">
                        {t.noAtRiskStudents}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "saved" && (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-slate-50 dark:bg-slate-700/70">
                  <tr className="text-left">
                    <th className="px-5">Title</th>
                    <th className="px-5">Type</th>
                    <th className="px-5">Generated At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {savedReports.length > 0 ? (
                    savedReports.map((rep) => (
                      <tr key={rep.report_id}>
                        <td className="px-5 text-sm font-semibold">{rep.title}</td>
                        <td className="px-5 text-xs text-teal-700 dark:text-teal-300">{rep.report_type}</td>
                        <td className="px-5 text-xs text-slate-500">{new Date(rep.generated_at).toLocaleString()}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="px-5 py-10 text-center text-sm text-slate-400">
                        No generated reports saved yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Generate Report Modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.generateReport}</h2>
            {modalError && (
              <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{modalError}</div>
            )}
            <form onSubmit={handleGenerateReport} noValidate className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">{t.reportType} *</label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                >
                  <option value="academic_performance">{t.academicPerformance}</option>
                  <option value="attendance_report">{t.attendanceReport}</option>
                  <option value="grade_distribution">{t.gradeDistribution}</option>
                  <option value="subject_performance">{t.subjectPerformance}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Grade Level (Optional)</label>
                <select
                  value={reportParams.grade_level}
                  onChange={(e) => setReportParams({ ...reportParams, grade_level: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                >
                  <option value="">All Grades</option>
                  <option value="9">Grade 9</option>
                  <option value="10">Grade 10</option>
                  <option value="11">Grade 11</option>
                  <option value="12">Grade 12</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.startDate}</label>
                  <input type="date" value={reportParams.start_date} onChange={(e) => setReportParams({ ...reportParams, start_date: e.target.value })} onBlur={() => handleParamBlur("start_date")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {paramErrors.start_date && <p className="mt-1 text-xs text-rose-600">{paramErrors.start_date}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.endDate}</label>
                  <input type="date" value={reportParams.end_date} onChange={(e) => setReportParams({ ...reportParams, end_date: e.target.value })} onBlur={() => handleParamBlur("end_date")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {paramErrors.end_date && <p className="mt-1 text-xs text-rose-600">{paramErrors.end_date}</p>}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowGenerateModal(false)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-semibold">{t.cancel}</button>
                <button type="submit" disabled={isSubmitting} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
                  {isSubmitting ? "Generating..." : t.generateReport}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Generated Transcript Modal */}
      {selectedTranscript && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Official Academic Transcript</h2>
                <p className="text-xs text-slate-500">
                  {selectedTranscript.data?.student_name} · {selectedTranscript.data?.student_number} ({selectedTranscript.data?.class_name})
                </p>
              </div>
              <button type="button" onClick={() => setSelectedTranscript(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="rounded-lg bg-teal-50 dark:bg-teal-900/30 p-3">
                <p className="text-xs text-teal-700 dark:text-teal-300">Overall Average</p>
                <p className="text-xl font-bold">{selectedTranscript.data?.overall_average ?? 0}%</p>
              </div>
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-900/30 p-3">
                <p className="text-xs text-emerald-700 dark:text-emerald-300">Attendance Rate</p>
                <p className="text-xl font-bold">{selectedTranscript.data?.attendance_rate ?? 0}%</p>
              </div>
            </div>
            <div className="space-y-2">
              {(selectedTranscript.data?.subjects || []).map((sub: any) => (
                <div key={sub.subject_name} className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs">
                  <span className="font-semibold">{sub.subject_name}</span>
                  <span>{sub.average_score}% ({sub.letter_grade})</span>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button type="button" onClick={() => window.print()} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">Print Transcript</button>
              <button type="button" onClick={() => setSelectedTranscript(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
