"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken } from "@/lib/auth";
import { authFetch, computeLetterGrade, Toast } from "../shared";
import { useLanguage } from "@/contexts/LanguageContext";
import { teacherTranslations } from "@/translations/teacher";
import { v, validateField } from "@/lib/validation";

interface SchoolClass {
  class_id?: number;
  class_name: string;
  academic_year: string;
}

interface ClassSubject {
  class_subject_id: number;
  class_id: number;
  school_class?: SchoolClass;
  subject?: {
    subject_id: number;
    subject_name: string;
  };
}

interface Student {
  student_id: number;
  student_number: string;
  user?: { full_name: string; email: string };
  full_name?: string;
}

const ASSESSMENT_TYPES = [
  { id: "QUIZ", label: "Quiz / Class Test", defaultMax: 10 },
  { id: "TEST", label: "Test", defaultMax: 10 },
  { id: "MID", label: "Midterm Examination", defaultMax: 30 },
  { id: "ASSIGNMENT", label: "Assignment", defaultMax: 20 },
  { id: "FINAL", label: "Final Examination", defaultMax: 50 },
  { id: "ATTENDANCE", label: "Attendance Mark", defaultMax: 100 },
];

export default function GradePage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = teacherTranslations[language];
  const fmt = (s: string, vars: Record<string, string | number>) =>
    Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{${k}}`, String(v)), s);
  const typeLabels: Record<string, string> = {
    QUIZ: t.quizTypeLabel,
    MID: t.midtermTypeLabel,
    ASSIGNMENT: t.assignmentLabel,
    FINAL: t.finalExamTypeLabel,
    ATTENDANCE: t.attendanceMarkTypeLabel,
  };
  const assessmentLabel = (id: string) => typeLabels[id] || id;
  const [token, setToken] = useState("");
  const [classes, setClasses] = useState<ClassSubject[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [semester, setSemester] = useState<1 | 2>(1);

  // scores[student_id][assessmentType] = score string
  const [scores, setScores] = useState<Record<number, Record<string, string>>>({});
  // Editable max score per assessment type
  const [typeMaxScores, setTypeMaxScores] = useState<Record<string, number>>(
    Object.fromEntries(ASSESSMENT_TYPES.map((t) => [t.id, t.defaultMax]))
  );
  const [existingMarks, setExistingMarks] = useState<any[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  // Per-student attendance rate fetched from attendance records: rate = % present
  const [attendanceRates, setAttendanceRates] = useState<
    Record<number, { rate: number; total: number; attended: number }>
  >({});

  const [loading, setLoading] = useState(true);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submittingApproval, setSubmittingApproval] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [gradeStatus, setGradeStatus] = useState<"DRAFT" | "SUBMITTED" | "APPROVED">("DRAFT");
  const [toast, setToast] = useState<Toast | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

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
        const firstClassId = data[0].class_id || data[0].school_class?.class_id || data[0].class_subject_id;
        setSelectedClassId(firstClassId);
      }
    } catch (e: any) {
      showToast(e.message || t.errLoadClasses, "error");
    } finally {
      setLoading(false);
    }
  }

  // Load students & existing marks when selectedClassId changes
  useEffect(() => {
    if (selectedClassId && token) {
      loadClassData(selectedClassId);
    }
  }, [selectedClassId, token]);

  async function loadClassData(classId: number) {
    setStudentsLoading(true);
    setValidationErrors([]);
    try {
      // 1. Fetch class roster
      const rosterData = await authFetch(`/api/teacher/classes/${classId}/roster`, {}, token);
      const studentList: Student[] = rosterData.students || rosterData || [];
      setStudents(Array.isArray(studentList) ? studentList : []);

      // 2. Fetch existing grades
      const gradesData = await authFetch(`/api/teacher/grades/${classId}`, {}, token);
      const marksList = gradesData?.student_marks || [];
      setExistingMarks(marksList);

      // 3. Fetch per-student attendance rates
      let ratesMap: Record<number, { rate: number; total: number; attended: number }> = {};
      try {
        const ratesData = await authFetch(`/api/teacher/attendance/student-rates/${classId}`, {}, token);
        (ratesData?.rates || []).forEach((r: any) => {
          ratesMap[r.student_id] = {
            rate: r.rate,
            total: r.total_days,
            attended: r.attended_days,
          };
        });
      } catch {
        // Attendance rates are optional — ignore failures
      }
      setAttendanceRates(ratesMap);

      // Initialize scores for every assessment type
      const initialScores: Record<number, Record<string, string>> = {};
      studentList.forEach((st) => {
        const studentMarkRecord = marksList.find((m: any) => m.student_id === st.student_id);
        const perType: Record<string, string> = {};
        ASSESSMENT_TYPES.forEach((type) => {
          const existingScore = studentMarkRecord?.marks?.[type.id];
          if (type.id === "ATTENDANCE" && ratesMap[st.student_id]?.total > 0) {
            // Auto-fill attendance mark: (attended days / total days) scaled to the column max
            const attMax = typeMaxScores[type.id] || type.defaultMax;
            const mark = Math.round(((ratesMap[st.student_id].rate / 100) * attMax) * 10) / 10;
            perType[type.id] = String(mark);
          } else {
            perType[type.id] = existingScore !== undefined && existingScore !== null ? String(existingScore) : "";
          }
        });
        initialScores[st.student_id] = perType;
      });
      setScores(initialScores);
    } catch (e: any) {
      showToast(e.message || t.errLoadGrades, "error");
    } finally {
      setStudentsLoading(false);
    }
  }

  function handleScoreChange(studentId: number, type: string, value: string) {
    setScores((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [type]: value,
      },
    }));
  }

  function handleMaxScoreChange(type: string, value: string) {
    const num = parseFloat(value);
    if (!isNaN(num) && num >= 1 && num <= 100) {
      const oldMax = typeMaxScores[type] || ASSESSMENT_TYPES.find((t) => t.id === type)?.defaultMax || num;
      setTypeMaxScores((prev) => ({ ...prev, [type]: num }));
      // Attendance marks are auto-derived percentages — rescale them to the new max
      if (type === "ATTENDANCE" && num !== oldMax) {
        setScores((prev) => {
          const next = { ...prev };
          Object.keys(next).forEach((sid) => {
            const raw = next[Number(sid)]?.[type];
            if (raw !== "" && raw !== undefined && !isNaN(parseFloat(raw))) {
              const rescaled = Math.round(parseFloat(raw) * (num / oldMax) * 10) / 10;
              next[Number(sid)] = { ...next[Number(sid)], [type]: String(rescaled) };
            }
          });
          return next;
        });
      }
    }
  }

  function validateGrades(): boolean {
    const errors: string[] = [];
    if (!selectedClassId) errors.push(t.errSelectClass);
    if (students.length === 0) errors.push(t.noStudentsEnrolled);

    let filledCount = 0;
    let hasOutOfRange = false;

    // Validate each editable type maximum (1-100, matches backend expectation)
    ASSESSMENT_TYPES.forEach((type) => {
      const maxErr = validateField(typeMaxScores[type.id], [
        v.number({ label: `${assessmentLabel(type.id)} ${t.maximumSuffix}`, min: 1, max: 100 }),
      ]);
      if (maxErr) {
        errors.push(maxErr);
      }
    });

    students.forEach((st) => {
      ASSESSMENT_TYPES.forEach((type) => {
        const val = scores[st.student_id]?.[type.id];
        if (val === "" || val === undefined) return;
        filledCount++;
        const max = typeMaxScores[type.id] || type.defaultMax;
        const cellError = validateField(val, [
          v.number({ label: t.score, min: 0, max }),
        ]);
        if (cellError) {
          hasOutOfRange = true;
        }
      });
    });

    if (filledCount === 0) {
      errors.push(t.errNoScores);
    }
    if (hasOutOfRange) {
      errors.push(t.errInvalidScores);
    }

    setValidationErrors(errors);
    return errors.length === 0;
  }

  async function handleSaveGrades(submitForApproval: boolean = false) {
    if (!validateGrades()) return;

    if (submitForApproval) {
      setSubmittingApproval(true);
    } else {
      setSaving(true);
    }

    try {
      const resolvedSubjectId = selectedClass?.subject?.subject_id || 1;
      let savedTypes = 0;

      // Save each assessment type separately
      for (const type of ASSESSMENT_TYPES) {
        const gradeEntries = students
          .map((st) => ({
            student_id: st.student_id,
            type: type.id,
            score: parseFloat(scores[st.student_id]?.[type.id] || ""),
            class_id: selectedClassId,
          }))
          .filter((g) => !isNaN(g.score));

        if (gradeEntries.length === 0) continue;

        await authFetch(
          "/api/teacher/grades/bulk",
          {
            method: "POST",
            body: JSON.stringify({
              class_id: selectedClassId,
              subject_id: resolvedSubjectId,
              submit_for_approval: false,
              semester,
              grades: gradeEntries,
            }),
          },
          token
        );
        savedTypes++;
      }

      if (submitForApproval) {
        const classSubjectId = selectedClass?.class_subject_id;
        if (!classSubjectId) throw new Error("The selected class subject could not be identified.");
        await authFetch(
          "/api/teacher/grades/final",
          {
            method: "POST",
            body: JSON.stringify({ class_subject_id: classSubjectId, semester }),
          },
          token,
        );
        setGradeStatus("SUBMITTED");
        showToast(fmt(t.gradesSubmitted, { count: savedTypes }), "success");
      } else {
        showToast(fmt(t.gradesDraftSaved, { count: savedTypes }), "success");
      }

      // Reload updated marks
      if (selectedClassId) {
        const gradesData = await authFetch(`/api/teacher/grades/${selectedClassId}`, {}, token);
        setExistingMarks(gradesData?.student_marks || []);
      }
    } catch (e: any) {
      showToast(e.message || t.errSaveGrades, "error");
    } finally {
      setSaving(false);
      setSubmittingApproval(false);
      setShowConfirmModal(false);
    }
  }

  const selectedClass = classes.find(
    (c) => (c.class_id || c.school_class?.class_id || c.class_subject_id) === selectedClassId
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-orange-200 dark:border-slate-600 border-t-orange-600 dark:border-t-orange-400 rounded-full animate-spin" />
          <p className="text-slate-500 dark:text-slate-400 font-medium">{t.loadingGrades}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-6 right-6 z-50 flex items-center gap-3 rounded-xl border px-5 py-4 shadow-lg max-w-sm animate-in slide-in-from-right-4 duration-300 ${
            toast.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-900/40 border-emerald-200 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300"
              : "bg-red-50 dark:bg-red-900/40 border-red-200 dark:border-red-700 text-red-800 dark:text-red-300"
          }`}
        >
          <span className="text-sm font-medium">{toast.text}</span>
        </div>
      )}

      {/* Confirmation Modal before Final Approval Submission */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {t.submitGradesTitle}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                {t.submitGradesDescA}{" "}
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {selectedClass?.school_class?.class_name || t.selectedClassFallback}
                </span>{" "}
                {t.submitGradesDescB}
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={submittingApproval}
                onClick={() => handleSaveGrades(true)}
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 text-white hover:bg-orange-700 transition shadow-none shadow-orange-600/20"
              >
                {submittingApproval ? t.submitting : t.confirmSubmit}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
            {t.gradeManagement}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            {t.gradePageSubtitle}
          </p>
        </div>

        {/* Status Badge */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{t.statusLabel}</span>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
              gradeStatus === "APPROVED"
                ? "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400"
                : gradeStatus === "SUBMITTED"
                ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
                : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
            }`}
          >
            {gradeStatus === "APPROVED" ? t.statusApproved : gradeStatus === "SUBMITTED" ? t.submitted : t.statusDraft}
          </span>
        </div>
      </div>

      {/* Step 1: Class Selection Card */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-none">
        <div>
          {/* Step 1: Select Class */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {t.selectClass} *
            </label>
            <select
              value={selectedClassId || ""}
              onChange={(e) => setSelectedClassId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 transition"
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
          <div className="mt-4">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Semester
            </label>
            <select
              value={semester}
              onChange={(event) => setSemester(Number(event.target.value) as 1 | 2)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-white"
            >
              <option value={1}>Semester 1</option>
              <option value={2}>Semester 2</option>
            </select>
          </div>
        </div>
      </div>

      {/* Validation Errors Alert */}
      {validationErrors.length > 0 && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4">
          <ul className="list-disc list-inside space-y-1">
            {validationErrors.map((err, i) => (
              <li key={i} className="text-sm text-red-600 dark:text-red-400">
                {err}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Step 3: Enter Scores Table */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none overflow-hidden">
        {/* Table Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50">
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white text-lg">
              {t.enterStudentScores}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {fmt(t.scoresDesc, { count: students.length })}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={saving || studentsLoading}
              onClick={() => handleSaveGrades(false)}
              className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              {saving ? t.savingDraft : t.saveDraft}
            </button>
            <button
              type="button"
              disabled={submittingApproval || studentsLoading}
              onClick={() => {
                if (validateGrades()) {
                  setShowConfirmModal(true);
                }
              }}
              className="rounded-xl bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition shadow-none shadow-orange-600/20"
            >
              {t.submitForApproval}
            </button>
          </div>
        </div>

        {/* Roster / Score Entry */}
        {studentsLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-3 border-orange-200 border-t-orange-600 rounded-full animate-spin" />
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.loadingRoster}</p>
            </div>
          </div>
        ) : students.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-slate-500 dark:text-slate-400 font-medium">{t.noStudentsFound}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-700/50 text-left border-b border-slate-200 dark:border-slate-700">
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">#</th>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t.studentName}</th>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t.studentIdLabel}</th>
                  {ASSESSMENT_TYPES.map((type) => (
                    <th key={type.id} className="px-3 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-center min-w-[110px]">
                      <div className="flex flex-col items-center gap-1">
                        <span>{assessmentLabel(type.id)}</span>
                        <span className="inline-flex items-center gap-1 text-[10px] normal-case font-medium text-slate-400">
                          {t.maxInline}
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={typeMaxScores[type.id] || type.defaultMax}
                            onChange={(e) => handleMaxScoreChange(type.id, e.target.value)}
                            className="w-12 text-center rounded-md border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-1 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-orange-500"
                          />
                        </span>
                      </div>
                    </th>
                  ))}
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-center">{t.gradeToDate}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {students.map((st, idx) => {
                  const studentMarkRecord = existingMarks.find((m: any) => m.student_id === st.student_id);
                  const savedMarks = studentMarkRecord?.marks || {};

                  // Grade to date = average percentage across all assessment types
                  // (uses entered scores where present, otherwise saved marks)
                  let sumPct = 0;
                  let countPct = 0;
                  ASSESSMENT_TYPES.forEach((type) => {
                    const max = typeMaxScores[type.id] || type.defaultMax;
                    const rawInput = scores[st.student_id]?.[type.id];
                    let val: number | null = null;
                    if (rawInput !== "" && rawInput !== undefined && !isNaN(parseFloat(rawInput))) {
                      val = parseFloat(rawInput);
                    } else if (typeof savedMarks[type.id] === "number" && savedMarks[type.id] > 0) {
                      val = savedMarks[type.id];
                    }
                    if (val !== null) {
                      sumPct += (val / max) * 100;
                      countPct++;
                    }
                  });
                  const gradeToDateFrom100 = countPct > 0 ? Math.min(100, Math.max(0, Math.round(sumPct / countPct))) : 0;
                  const hasAnyMarks = countPct > 0;

                  return (
                    <tr key={st.student_id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/40 transition">
                      <td className="px-5 py-4 text-sm text-slate-400 font-medium">{idx + 1}</td>
                      <td className="px-5 py-4">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {st.user?.full_name || st.full_name || t.student}
                        </p>
                        <p className="text-xs text-slate-400">{st.user?.email || ""}</p>
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-500 dark:text-slate-400 font-mono">
                        {st.student_number || `STU-${st.student_id}`}
                      </td>
                      {ASSESSMENT_TYPES.map((type) => {
                        const max = typeMaxScores[type.id] || type.defaultMax;
                        const scoreVal = scores[st.student_id]?.[type.id] ?? "";
                        const numScore = parseFloat(scoreVal);
                        const hasValue = scoreVal !== "" && !isNaN(numScore);
                        const isInvalid = hasValue && (numScore < 0 || numScore > max);
                        const letter = hasValue ? computeLetterGrade(numScore, max) : "-";
                        const letterColor =
                          letter === "A"
                            ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400"
                            : letter === "B"
                            ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                            : letter === "C"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                            : letter === "D"
                            ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400"
                            : letter === "F"
                            ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                            : "text-slate-400";

                        const attInfo = attendanceRates[st.student_id];

                        return (
                          <td key={type.id} className="px-3 py-4 text-center">
                            <div className="inline-flex flex-col items-center gap-1">
                              <input
                                type="number"
                                min="0"
                                max={max}
                                step="0.5"
                                value={scoreVal}
                                onChange={(e) => handleScoreChange(st.student_id, type.id, e.target.value)}
                                placeholder="—"
                                title={
                                  type.id === "ATTENDANCE" && attInfo && attInfo.total > 0
                                    ? fmt(t.autoFilledTitle, { attended: attInfo.attended, total: attInfo.total, rate: attInfo.rate })
                                    : undefined
                                }
                                className={`w-20 text-center rounded-xl border px-2 py-1.5 text-sm font-semibold focus:outline-none focus:ring-2 transition ${
                                  isInvalid
                                    ? "border-red-400 bg-red-50 text-red-700 focus:ring-red-500"
                                    : type.id === "ATTENDANCE" && attInfo && attInfo.total > 0
                                    ? "border-sky-200 dark:border-sky-700 bg-sky-50 dark:bg-sky-900/20 text-sky-900 dark:text-sky-100 focus:ring-sky-500"
                                    : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white focus:ring-orange-500"
                                }`}
                              />
                              <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-bold ${letterColor}`}>
                                {letter}
                              </span>
                              {type.id === "ATTENDANCE" && attInfo && attInfo.total > 0 && (
                                <span className="text-[9px] font-medium text-sky-500 dark:text-sky-400" title={fmt(t.daysRecordedTitle, { attended: attInfo.attended, total: attInfo.total })}>
                                  {fmt(t.autoBadge, { attended: attInfo.attended, total: attInfo.total })}
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-5 py-4 text-center">
                        {hasAnyMarks ? (
                          <div className="inline-flex flex-col items-center gap-1">
                            <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                              gradeToDateFrom100 >= 80
                                ? "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300"
                                : gradeToDateFrom100 >= 65
                                ? "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300"
                                : gradeToDateFrom100 >= 50
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                : "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                            }`}>
                              {gradeToDateFrom100} / 100
                            </span>
                            <div className="w-16 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  gradeToDateFrom100 >= 80
                                    ? "bg-orange-500"
                                    : gradeToDateFrom100 >= 65
                                    ? "bg-blue-500"
                                    : gradeToDateFrom100 >= 50
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                                }`}
                                style={{ width: `${Math.min(100, Math.max(5, gradeToDateFrom100))}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 font-medium">- / 100</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
