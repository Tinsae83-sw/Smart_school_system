"use client";

import { useEffect, useState } from "react";
import { vpAcademicApi } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAcademicTranslations } from "@/translations/vp-academic";

interface AttendanceRecord {
  record_id: number;
  student_id: number;
  date: string;
  status: string;
  remarks?: string | null;
  recorded_by?: string | null;
}

interface StudentGradeItem {
  subject: string;
  type: string;
  score: number;
  letter?: string | null;
}

interface StudentAttendanceGradeRow {
  student_id: number;
  student_number: string;
  student_name: string;
  email: string;
  class_id: number | null;
  class_name: string;
  attendance: {
    total: number;
    present: number;
    absent: number;
    late: number;
    attendance_rate: number;
    latest_status: string | null;
    latest_date: string | null;
    recent_records: AttendanceRecord[];
  };
  grades: {
    assessments_count: number;
    average_grade: number;
    letter_grade: string;
    items: StudentGradeItem[];
  };
}

interface ClassSummaryRow {
  class_name: string;
  total_students: number;
  attendance_rate: number;
  average_grade: number;
  top_performing_subject?: string;
  needs_improvement_subject?: string;
}

interface TeacherAttendanceRecord {
  record_id: number;
  teacher_id: number;
  teacher_name: string;
  date: string;
  status: string;
  remarks?: string;
  recorded_by?: string;
}

interface SchoolClass {
  class_id: number;
  class_name: string;
}

interface Teacher {
  teacher_id: number;
  full_name?: string;
  user?: { full_name: string };
  department?: string | null;
}

export default function AttendancePage() {
  const { language } = useLanguage();
  const t = vpAcademicTranslations[language];

  const [activeTab, setActiveTab] = useState<"students" | "classes" | "teachers">("students");
  const [studentRows, setStudentRows] = useState<StudentAttendanceGradeRow[]>([]);
  const [classSummary, setClassSummary] = useState<ClassSummaryRow[]>([]);
  const [teacherAttendance, setTeacherAttendance] = useState<TeacherAttendanceRecord[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const [selectedClass, setSelectedClass] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [filterByDate, setFilterByDate] = useState<boolean>(false);

  const [selectedStudent, setSelectedStudent] = useState<StudentAttendanceGradeRow | null>(null);

  useEffect(() => {
    fetchData();
  }, [activeTab, selectedClass, selectedDate, filterByDate]);

  async function fetchData() {
    setLoading(true);
    setErrorMessage("");
    try {
      const classesRes = await vpAcademicApi.get("/classes");
      if (classesRes.ok) {
        const clsData = await classesRes.json();
        setClasses(Array.isArray(clsData) ? clsData : Array.isArray(clsData?.classes) ? clsData.classes : []);
      }

      if (activeTab === "students") {
        const params = new URLSearchParams();
        if (selectedClass) params.set("class_id", selectedClass);
        if (searchQuery.trim()) params.set("search", searchQuery.trim());
        if (filterByDate && selectedDate) {
          params.set("start_date", selectedDate);
          params.set("end_date", selectedDate);
        }
        const res = await vpAcademicApi.get(`/academic/attendance/students?${params.toString()}`);
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setErrorMessage(err.error || "Unable to load student attendance and grades.");
          setStudentRows([]);
        } else {
          const data = await res.json();
          setStudentRows(Array.isArray(data) ? data : []);
        }
      } else if (activeTab === "classes") {
        const res = await vpAcademicApi.get("/academic/grades");
        if (res.ok) {
          const data = await res.json();
          setClassSummary(Array.isArray(data) ? data : []);
        } else {
          setClassSummary([]);
        }
      } else if (activeTab === "teachers") {
        const [teachersRes, attendanceRes] = await Promise.all([
          vpAcademicApi.get("/teachers"),
          vpAcademicApi.get(`/teachers/attendance?date=${selectedDate}`),
        ]);
        if (teachersRes.ok) {
          const tData = await teachersRes.json();
          setTeachers(Array.isArray(tData) ? tData : Array.isArray(tData?.teachers) ? tData.teachers : []);
        }
        if (attendanceRes.ok) {
          const aData = await attendanceRes.json();
          setTeacherAttendance(Array.isArray(aData) ? aData : []);
        } else {
          setTeacherAttendance([]);
        }
      }
    } catch (error) {
      console.error("Failed to fetch attendance data:", error);
      setErrorMessage("Network error while loading attendance records.");
    } finally {
      setLoading(false);
    }
  }

  function getStatusLabel(status: string | null) {
    switch (status) {
      case "PRESENT":
        return t.present;
      case "ABSENT":
        return t.absent;
      case "LATE":
        return t.late;
      default:
        return t.notRecorded || "Not Recorded";
    }
  }

  function getStatusColor(status: string | null) {
    switch (status) {
      case "PRESENT":
        return "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
      case "ABSENT":
        return "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300";
      case "LATE":
        return "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
      default:
        return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400";
    }
  }

  const filteredStudents = studentRows.filter((row) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      row.student_name.toLowerCase().includes(q) ||
      row.student_number.toLowerCase().includes(q) ||
      row.class_name.toLowerCase().includes(q)
    );
  });

  const totals = filteredStudents.reduce(
    (acc, r) => {
      acc.present += r.attendance.present;
      acc.absent += r.attendance.absent;
      acc.late += r.attendance.late;
      acc.records += r.attendance.total;
      if (r.grades.assessments_count > 0) {
        acc.gradeSum += r.grades.average_grade;
        acc.gradedStudents += 1;
      }
      return acc;
    },
    { present: 0, absent: 0, late: 0, records: 0, gradeSum: 0, gradedStudents: 0 }
  );

  const avgSchoolGrade = totals.gradedStudents > 0 ? (totals.gradeSum / totals.gradedStudents).toFixed(1) : "N/A";
  const overallAttRate = totals.records > 0 ? ((totals.present / totals.records) * 100).toFixed(1) : "0.0";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.attendanceManagement}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track daily student & teacher attendance alongside each student&apos;s academic grade performance.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-300">
          {errorMessage}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/60">
        {[
          { id: "students", label: `${t.studentAttendance} & Grades` },
          { id: "classes", label: t.classSummary },
          { id: "teachers", label: t.teacherAttendance },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as "students" | "classes" | "teachers")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === tab.id
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        {activeTab === "students" && (
          <>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student name, ID, or class..."
              className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none dark:border-slate-600 dark:bg-slate-700 dark:text-white"
            />
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none dark:border-slate-600 dark:bg-slate-700 dark:text-white"
            >
              <option value="">{t.allClasses}</option>
              {classes.map((cls) => (
                <option key={cls.class_id} value={cls.class_id}>
                  {cls.class_name}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={filterByDate}
                onChange={(e) => setFilterByDate(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              Filter by specific date
            </label>
          </>
        )}
        {(filterByDate || activeTab === "teachers") && (
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none dark:border-slate-600 dark:bg-slate-700 dark:text-white"
          />
        )}
      </div>

      {/* Overview Cards on Student Tab */}
      {activeTab === "students" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Students Listed</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{filteredStudents.length}</p>
            <p className="mt-1 text-xs text-slate-400">{totals.records} attendance logs</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/40 dark:bg-emerald-900/20">
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Overall Attendance</p>
            <p className="mt-1 text-2xl font-bold text-emerald-900 dark:text-emerald-200">{overallAttRate}%</p>
            <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-400">
              {totals.present} Present · {totals.late} Late · {totals.absent} Absent
            </p>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 dark:border-sky-900/40 dark:bg-sky-900/20">
            <p className="text-xs font-medium uppercase tracking-wider text-sky-700 dark:text-sky-300">Average Grade</p>
            <p className="mt-1 text-2xl font-bold text-sky-900 dark:text-sky-200">{avgSchoolGrade}{avgSchoolGrade !== "N/A" ? "%" : ""}</p>
            <p className="mt-1 text-xs text-sky-700/80 dark:text-sky-400">{totals.gradedStudents} students with scores</p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 dark:border-rose-900/40 dark:bg-rose-900/20">
            <p className="text-xs font-medium uppercase tracking-wider text-rose-700 dark:text-rose-300">Low Attendance (&lt;75%)</p>
            <p className="mt-1 text-2xl font-bold text-rose-900 dark:text-rose-200">
              {filteredStudents.filter((s) => s.attendance.total > 0 && s.attendance.attendance_rate < 75).length}
            </p>
            <p className="mt-1 text-xs text-rose-700/80 dark:text-rose-400">Students requiring follow-up</p>
          </div>
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <div className="flex items-center justify-center py-14">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
          <div className="overflow-x-auto">
            {activeTab === "students" && (
              <table className="min-w-full">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-700/50 dark:text-slate-400">
                    <th className="px-5 py-3.5">Student</th>
                    <th className="px-5 py-3.5">{t.classLabel}</th>
                    <th className="px-5 py-3.5">Latest Status</th>
                    <th className="px-5 py-3.5">Attendance (P/A/L)</th>
                    <th className="px-5 py-3.5">Grade Average</th>
                    <th className="px-5 py-3.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {filteredStudents.map((row) => (
                    <tr
                      key={row.student_id}
                      onClick={() => setSelectedStudent(row)}
                      className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-700/40"
                    >
                      <td className="px-5 py-3.5">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{row.student_name}</p>
                        <p className="text-xs text-slate-500">{row.student_number}</p>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-slate-600 dark:text-slate-300">{row.class_name}</td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(row.attendance.latest_status)}`}>
                          {getStatusLabel(row.attendance.latest_status)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm">
                        <div className="flex items-center gap-2">
                          <span className={`font-semibold ${row.attendance.total > 0 && row.attendance.attendance_rate < 75 ? "text-rose-600" : "text-slate-900 dark:text-white"}`}>
                            {row.attendance.total > 0 ? `${row.attendance.attendance_rate}%` : "N/A"}
                          </span>
                          <span className="text-xs text-slate-400">
                            ({row.attendance.present}P / {row.attendance.absent}A / {row.attendance.late}L)
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-sm">
                        {row.grades.assessments_count > 0 ? (
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">{row.grades.average_grade}%</span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                              {row.grades.letter_grade}
                            </span>
                            <span className="text-xs text-slate-400">({row.grades.assessments_count} scores)</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No grades yet</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedStudent(row);
                          }}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredStudents.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                        {t.noAttendanceData}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {activeTab === "classes" && (
              <table className="min-w-full">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-700/50 dark:text-slate-400">
                    <th className="px-5 py-3.5">{t.classLabel}</th>
                    <th className="px-5 py-3.5">{t.totalStudents}</th>
                    <th className="px-5 py-3.5">{t.attendanceRateLabel}</th>
                    <th className="px-5 py-3.5">Average Grade</th>
                    <th className="px-5 py-3.5">Top Subject</th>
                    <th className="px-5 py-3.5">Needs Focus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {classSummary.map((summary) => (
                    <tr key={summary.class_name} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                      <td className="px-5 py-3.5 text-sm font-semibold text-slate-900 dark:text-white">{summary.class_name}</td>
                      <td className="px-5 py-3.5 text-sm text-slate-600 dark:text-slate-300">{summary.total_students}</td>
                      <td className="px-5 py-3.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                        {summary.attendance_rate.toFixed(1)}%
                      </td>
                      <td className="px-5 py-3.5 text-sm font-semibold text-slate-900 dark:text-white">
                        {summary.average_grade.toFixed(1)}%
                      </td>
                      <td className="px-5 py-3.5 text-sm text-slate-600 dark:text-slate-300">{summary.top_performing_subject || "N/A"}</td>
                      <td className="px-5 py-3.5 text-sm text-slate-500 dark:text-slate-400">{summary.needs_improvement_subject || "N/A"}</td>
                    </tr>
                  ))}
                  {classSummary.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                        {t.noAttendanceData}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {activeTab === "teachers" && (
              <table className="min-w-full">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-700/50 dark:text-slate-400">
                    <th className="px-5 py-3.5">{t.teacherLabel}</th>
                    <th className="px-5 py-3.5">{t.departmentLabel}</th>
                    <th className="px-5 py-3.5">{t.dateLabel}</th>
                    <th className="px-5 py-3.5">{t.status}</th>
                    <th className="px-5 py-3.5">{t.remarks}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {teacherAttendance.map((record) => (
                    <tr key={record.record_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                      <td className="px-5 py-3.5 text-sm font-medium text-slate-900 dark:text-white">{record.teacher_name}</td>
                      <td className="px-5 py-3.5 text-sm text-slate-500 dark:text-slate-300">
                        {teachers.find((tr) => tr.teacher_id === record.teacher_id)?.department || t.notProvided}
                      </td>
                      <td className="px-5 py-3.5 text-sm text-slate-500 dark:text-slate-300">
                        {new Date(record.date).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(record.status)}`}>
                          {getStatusLabel(record.status)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-slate-500 dark:text-slate-300">{record.remarks || "-"}</td>
                    </tr>
                  ))}
                  {teacherAttendance.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-400">
                        {t.noAttendanceRecords}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Specific Student Attendance + Grade Detail Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-5 flex items-start justify-between border-b border-slate-200 pb-4 dark:border-slate-700">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{selectedStudent.student_name}</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  ID: {selectedStudent.student_number} · Class: {selectedStudent.class_name} · {selectedStudent.email}
                </p>
              </div>
              <button
                onClick={() => setSelectedStudent(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700"
              >
                ✕
              </button>
            </div>

            <div className="mb-6 grid gap-3 sm:grid-cols-5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/40 dark:bg-emerald-900/20">
                <p className="text-xs text-emerald-700 dark:text-emerald-300">{t.present}</p>
                <p className="text-xl font-bold text-emerald-900 dark:text-emerald-200">{selectedStudent.attendance.present}</p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 dark:border-rose-900/40 dark:bg-rose-900/20">
                <p className="text-xs text-rose-700 dark:text-rose-300">{t.absent}</p>
                <p className="text-xl font-bold text-rose-900 dark:text-rose-200">{selectedStudent.attendance.absent}</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/40 dark:bg-amber-900/20">
                <p className="text-xs text-amber-700 dark:text-amber-300">{t.late}</p>
                <p className="text-xl font-bold text-amber-900 dark:text-amber-200">{selectedStudent.attendance.late}</p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 dark:border-sky-900/40 dark:bg-sky-900/20">
                <p className="text-xs text-sky-700 dark:text-sky-300">{t.attendanceRateLabel}</p>
                <p className="text-xl font-bold text-sky-900 dark:text-sky-200">{selectedStudent.attendance.attendance_rate}%</p>
              </div>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 dark:border-indigo-900/40 dark:bg-indigo-900/20">
                <p className="text-xs text-indigo-700 dark:text-indigo-300">Avg Grade</p>
                <p className="text-xl font-bold text-indigo-900 dark:text-indigo-200">
                  {selectedStudent.grades.assessments_count > 0
                    ? `${selectedStudent.grades.average_grade}% (${selectedStudent.grades.letter_grade})`
                    : "N/A"}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Student Grades Section */}
              <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-700/50 dark:text-white">
                  Academic Grades ({selectedStudent.grades.assessments_count})
                </div>
                <div className="max-h-64 overflow-y-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-left text-xs uppercase text-slate-500 dark:border-slate-700">
                        <th className="px-4 py-2.5">Subject</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Score</th>
                        <th className="px-4 py-2.5">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {selectedStudent.grades.items.map((g, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">{g.subject}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-500">{g.type}</td>
                          <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-200">{g.score}</td>
                          <td className="px-4 py-2.5">
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                              {g.letter || "-"}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {selectedStudent.grades.items.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-400">
                            No grade records available for this student.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent Attendance Log */}
              <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-700/50 dark:text-white">
                  Recent Attendance Records ({selectedStudent.attendance.total})
                </div>
                <div className="max-h-64 overflow-y-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-left text-xs uppercase text-slate-500 dark:border-slate-700">
                        <th className="px-4 py-2.5">{t.dateLabel}</th>
                        <th className="px-4 py-2.5">{t.status}</th>
                        <th className="px-4 py-2.5">{t.remarks}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {selectedStudent.attendance.recent_records.map((rec) => (
                        <tr key={rec.record_id}>
                          <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">
                            {new Date(rec.date).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${getStatusColor(rec.status)}`}>
                              {getStatusLabel(rec.status)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-500">{rec.remarks || "-"}</td>
                        </tr>
                      ))}
                      {selectedStudent.attendance.recent_records.length === 0 && (
                        <tr>
                          <td colSpan={3} className="px-4 py-8 text-center text-xs text-slate-400">
                            No attendance records found for this student.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end border-t border-slate-200 pt-4 dark:border-slate-700">
              <button
                onClick={() => setSelectedStudent(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
