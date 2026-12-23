"use client";

import React, { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { vpAcademicApi } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAcademicTranslations } from "@/translations/vp-academic";
import { v, validateForm, validateField, type Validator } from "@/lib/validation";

// ==================== CONSTANTS ====================
const EXAM_TYPES = ["MIDTERM", "FINAL", "UNIT_TEST", "PRACTICAL"] as const;
const EXAM_STATUSES = ["APPROVED", "PENDING_APPROVAL", "COMPLETED", "DRAFT"] as const;

const examCreateValidators: Record<string, Validator[]> = {
  title: [v.required("Exam title"), v.minLength(3, "Exam title"), v.maxLength(200, "Exam title")],
  exam_date: [v.required("Exam date"), v.date("Exam date")],
  duration_minutes: [v.number({ label: "Duration", min: 15, max: 360, integer: true, required: true })],
  total_marks: [v.number({ label: "Total marks", min: 1, max: 500, integer: true, required: true })],
  selected_class_subjects: [
    (value) => (Array.isArray(value) && value.length > 0 ? null : "Select at least one class subject."),
  ],
};

const examEditValidators: Record<string, Validator[]> = {
  title: examCreateValidators.title,
  exam_date: examCreateValidators.exam_date,
  duration_minutes: examCreateValidators.duration_minutes,
  total_marks: examCreateValidators.total_marks,
};

const autoScheduleValidators: Record<string, Validator[]> = {
  start_date: [v.required("Start date"), v.date("Start date")],
  end_date: [
    v.required("End date"),
    v.date("End date"),
    v.dateAfter("start_date", "End date", "End date must be on or after the start date."),
  ],
  duration_minutes: [v.number({ label: "Duration", min: 15, max: 360, integer: true, required: true })],
  total_marks: [v.number({ label: "Total marks", min: 1, max: 500, integer: true, required: true })],
  rooms: [v.required("Rooms"), v.minLength(2, "Rooms")],
};

const nationalExamValidators: Record<string, Validator[]> = {
  exam_name: [v.required("Exam name"), v.minLength(2, "Exam name"), v.maxLength(150, "Exam name")],
  academic_year: [
    v.required("Academic year"),
    v.pattern(/^\d{4}-\d{4}$/, "Academic year must be in YYYY-YYYY format."),
  ],
  total_candidates: [v.number({ label: "Total candidates", min: 1, integer: true, required: true })],
  passed_count: [
    v.number({ label: "Passed count", min: 0, integer: true, required: true }),
    (value, values) => {
      const passed = Number(value);
      const total = Number(values.total_candidates);
      if (!Number.isNaN(passed) && !Number.isNaN(total) && passed > total) {
        return "Passed count cannot exceed total candidates.";
      }
      return null;
    },
  ],
};

// Subject to department mapping for subjects without department data
const SUBJECT_DEPARTMENT_MAP: Record<string, string> = {
  // Natural Sciences
  'Physics': 'Natural',
  'Chemistry': 'Natural',
  'Biology': 'Natural',
  'Mathematics': 'Natural',
  'Advanced Mathematics': 'Natural',
  'Physical Science': 'Natural',
  'Geology': 'Natural',
  'Astronomy': 'Natural',
  
  // Social Sciences
  'History': 'Social',
  'Geography': 'Social',
  'Civics': 'Social',
  'Economics': 'Social',
  'Sociology': 'Social',
  'Psychology': 'Social',
  'Political Science': 'Social',
  'Ethiopian History': 'Social',
  'World History': 'Social',
  
  // Languages (General)
  'English': 'General',
  'Amharic': 'General',
  'Afaan Oromo': 'General',
  'Tigrinya': 'General',
  'French': 'General',
  'Arabic': 'General',
  'Literature': 'General',
  
  // Other (General)
  'Physical Education': 'General',
  'Art': 'General',
  'Music': 'General',
  'Information Technology': 'General',
  'Computer Science': 'General',
  'Technical Drawing': 'General',
  'Entrepreneurship': 'General',
};

// Function to get department from subject name
const getDepartmentFromSubject = (subjectName: string): string => {
  for (const [subject, department] of Object.entries(SUBJECT_DEPARTMENT_MAP)) {
    if (subjectName.toLowerCase().includes(subject.toLowerCase())) {
      return department;
    }
  }
  return 'General';
};

// ==================== TYPES & INTERFACES ====================
type ExamType = typeof EXAM_TYPES[number];
type ExamStatus = typeof EXAM_STATUSES[number];

interface Exam {
  exam_id: number;
  title: string;
  type: ExamType;
  subject: string;
  subject_department?: string;
  class: string;
  exam_date: string;
  exam_time?: string;
  duration_minutes: number;
  total_marks: number;
  status: ExamStatus;
  created_by: string;
  approved_by?: string;
  invigilators: string[];
  room?: string;
  coordinator?: string;
}

interface ClassSubject {
  class_subject_id: number;
  class_id: number;
  subject_id: number;
  school_class?: {
    class_id: number;
    class_name: string;
  };
  subject?: {
    subject_id: number;
    subject_name: string;
    subject_code: string;
    department?: string;
  };
}

interface ExamFormData {
  title: string;
  exam_type: string;
  selected_class_subjects: number[];
  exam_date: string;
  exam_time: string;
  duration_minutes: string;
  total_marks: string;
  room: string;
  invigilators: string;
  coordinator: string;
}

// ==================== UTILITY FUNCTIONS ====================
const formatDate = (dateString: string, language: "en" | "am"): string => {
  return new Date(dateString).toLocaleDateString(language === "am" ? "am-ET" : "en-US");
};

const getStatusColor = (status: ExamStatus): string => {
  const colors: Record<ExamStatus, string> = {
    APPROVED: "bg-orange-50 text-emerald-700 dark:bg-orange-900/30 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800",
    PENDING_APPROVAL: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border border-amber-200 dark:border-amber-800",
    COMPLETED: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-800",
    DRAFT: "bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700",
  };
  return colors[status] || colors.DRAFT;
};

const formatStatus = (status: ExamStatus, t: typeof vpAcademicTranslations.en): string => {
  const statusLabels: Record<ExamStatus, string> = {
    APPROVED: t.statusApproved,
    PENDING_APPROVAL: t.statusPendingApproval,
    COMPLETED: t.statusCompleted,
    DRAFT: t.statusDraft,
  };
  return statusLabels[status];
};

const formatExamType = (type: ExamType, t: typeof vpAcademicTranslations.en): string => {
  const typeLabels: Record<ExamType, string> = {
    MIDTERM: t.examTypeMidterm,
    FINAL: t.examTypeFinal,
    UNIT_TEST: t.examTypeUnitTest,
    PRACTICAL: t.examTypePractical,
  };
  return typeLabels[type];
};

// ==================== MAIN COMPONENT ====================
export default function ExamsPage() {
  const { language } = useLanguage();
  const t = vpAcademicTranslations[language];
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAutoModal, setShowAutoModal] = useState(false);
  const [showInvigilatorModal, setShowInvigilatorModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [classSubjects, setClassSubjects] = useState<ClassSubject[]>([]);
  const [teachersList, setTeachersList] = useState<Array<{ teacher_id: number; user: { full_name: string } }>>([]);
  const [selectedInvigilatorIds, setSelectedInvigilatorIds] = useState<number[]>([]);
  const [activeExamTab, setActiveExamTab] = useState<"schedules" | "national">("schedules");
  const [sourceFilter, setSourceFilter] = useState<"" | "auto" | "manual">("");
  const [examResultsData, setExamResultsData] = useState<{ results: any[]; analysis: any } | null>(null);
  const [nationalComparison, setNationalComparison] = useState<any[]>([]);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [modalError, setModalError] = useState("");
  const [examErrors, setExamErrors] = useState<Record<string, string>>({});
  const [autoErrors, setAutoErrors] = useState<Record<string, string>>({});
  const [nationalErrors, setNationalErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const fetchDataRef = useRef<{ isFetching: boolean }>({ isFetching: false });
  const [autoForm, setAutoForm] = useState({
    title_prefix: "Midterm Exam",
    exam_type: "MIDTERM",
    start_date: "",
    end_date: "",
    slots_per_day: 2,
    first_slot_time: "09:00",
    second_slot_time: "13:30",
    duration_minutes: "90",
    total_marks: "100",
    rooms: "Hall A, Hall B, Room 101, Room 102, Room 201",
    assign_invigilators: true,
    auto_approve: false,
  });
  const [nationalForm, setNationalForm] = useState({
    exam_name: "EGSECE / ESSLCE",
    academic_year: `${new Date().getFullYear() - 1}-${new Date().getFullYear()}`,
    grade_level: "12",
    total_candidates: "",
    passed_count: "",
  });
  const [formData, setFormData] = useState<ExamFormData>({
    title: "",
    exam_type: "MIDTERM",
    selected_class_subjects: [],
    exam_date: "",
    exam_time: "",
    duration_minutes: "",
    total_marks: "",
    room: "",
    invigilators: "",
    coordinator: ""
  });

  // ==================== API FUNCTIONS ====================
  const fetchExams = useCallback(async () => {
    if (fetchDataRef.current.isFetching) return;
    fetchDataRef.current.isFetching = true;
    setLoading(true);
    setError(null);
    try {
      const res = await vpAcademicApi.get('/exams');

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || errorData.message || "Failed to fetch exams");
      }

      const data = await res.json();
      const examArray = data.exams || data || [];
      const mappedData = examArray.map((exam: any) => ({
        exam_id: exam.exam_id,
        title: exam.title,
        type: exam.exam_type,
        subject: exam.subject,
        subject_department: exam.subject_department,
        class: exam.class,
        exam_date: exam.exam_date,
        exam_time: exam.exam_time,
        duration_minutes: exam.duration_minutes,
        total_marks: exam.total_marks,
        status: exam.status,
        created_by: exam.created_by,
        approved_by: exam.approved_by,
        invigilators: exam.invigilators || [],
        room: exam.room,
        coordinator: exam.coordinator
      }));
      setExams(mappedData);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to fetch exams";
      setError(errorMessage);
      console.error("Error fetching exams:", err);
    } finally {
      setLoading(false);
      fetchDataRef.current.isFetching = false;
    }
  }, []);

  const fetchAllClassSubjects = useCallback(async () => {
    try {
      const [csRes, teachRes, compRes] = await Promise.all([
        vpAcademicApi.get(`/../admin/class-subject`),
        vpAcademicApi.get('/teachers'),
        vpAcademicApi.get('/exams/comparison'),
      ]);

      if (csRes.ok) {
        const data = await csRes.json();
        setClassSubjects(data.class_subjects || []);
      }
      if (teachRes.ok) {
        const tData = await teachRes.json();
        setTeachersList(Array.isArray(tData) ? tData : (tData.teachers || []));
      }
      if (compRes.ok) {
        const cData = await compRes.json();
        setNationalComparison(Array.isArray(cData) ? cData : (cData.comparison || cData.results || []));
      }
    } catch (err) {
      console.error("Error fetching class subjects:", err);
    }
  }, []);

  // --- Initial data loading ---
  useEffect(() => {
    fetchExams();
    fetchAllClassSubjects();
  }, [fetchExams, fetchAllClassSubjects]);

  // ==================== EVENT HANDLERS ====================
  const handleClassSubjectToggle = useCallback((classSubjectId: number) => {
    setFormData(prev => ({
      ...prev,
      selected_class_subjects: prev.selected_class_subjects.includes(classSubjectId)
        ? prev.selected_class_subjects.filter(id => id !== classSubjectId)
        : [...prev.selected_class_subjects, classSubjectId]
    }));
  }, []);

  const resetFormData = useCallback(() => {
    setFormData({
      title: "",
      exam_type: "MIDTERM",
      selected_class_subjects: [],
      exam_date: "",
      exam_time: "",
      duration_minutes: "",
      total_marks: "",
      room: "",
      invigilators: "",
      coordinator: ""
    });
    setExamErrors({});
  }, []);

  const handleExamBlur = useCallback((field: string) => {
    const rules = showEditModal ? examEditValidators : examCreateValidators;
    const message = validateField(formData[field as keyof typeof formData], rules[field], formData as unknown as Record<string, unknown>);
    setExamErrors(prev => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }, [formData, showEditModal]);

  const handleAutoBlur = useCallback((field: string) => {
    const message = validateField(autoForm[field as keyof typeof autoForm], autoScheduleValidators[field], autoForm as unknown as Record<string, unknown>);
    setAutoErrors(prev => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }, [autoForm]);

  const handleNationalBlur = useCallback((field: string) => {
    const message = validateField(nationalForm[field as keyof typeof nationalForm], nationalExamValidators[field], nationalForm as unknown as Record<string, unknown>);
    setNationalErrors(prev => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }, [nationalForm]);

  const handleCreateExam = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError("");
    if (isSubmitting) return;
    const validation = validateForm(formData as unknown as Record<string, unknown>, examCreateValidators);
    setExamErrors(validation.errors);
    if (!validation.isValid) {
      setModalError(Object.values(validation.errors)[0] || t.selectAtLeastOne);
      return;
    }
    const dur = parseInt(formData.duration_minutes);
    const marks = parseInt(formData.total_marks);

    setIsSubmitting(true);
    try {
      for (const class_subject_id of formData.selected_class_subjects) {
        const res = await vpAcademicApi.post('/exams', {
          class_subject_id,
          title: formData.title.trim(),
          exam_type: formData.exam_type,
          exam_date: formData.exam_date,
          exam_time: formData.exam_time || undefined,
          duration_minutes: dur,
          total_marks: marks,
          room: formData.room.trim() || undefined,
          coordinator: formData.coordinator.trim() || "VP Academic (Manual)",
        });
        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          setModalError(errorData.error || errorData.message || "Failed to create exam schedule.");
          return;
        }
      }

      setShowCreateModal(false);
      resetFormData();
      setExamErrors({});
      setStatusMessage({ type: "success", message: "Manual exam schedule created successfully." });
      await fetchExams();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to create exam";
      setModalError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  }, [formData, resetFormData, fetchExams, isSubmitting, t.selectAtLeastOne]);

  const handleAutoSchedule = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError("");
    const validation = validateForm(autoForm as unknown as Record<string, unknown>, autoScheduleValidators);
    setAutoErrors(validation.errors);
    if (!validation.isValid) {
      setModalError(Object.values(validation.errors)[0]);
      return;
    }
    const dur = parseInt(autoForm.duration_minutes);
    const marks = parseInt(autoForm.total_marks);
    const roomList = autoForm.rooms.split(',').map(r => r.trim()).filter(Boolean);
    if (roomList.length === 0) {
      setModalError("Provide at least one exam room (comma-separated).");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await vpAcademicApi.post('/exams/auto-schedule', {
        title_prefix: autoForm.title_prefix.trim() || autoForm.exam_type,
        exam_type: autoForm.exam_type,
        start_date: autoForm.start_date,
        end_date: autoForm.end_date,
        slots_per_day: autoForm.slots_per_day,
        first_slot_time: autoForm.first_slot_time,
        second_slot_time: autoForm.second_slot_time,
        duration_minutes: dur,
        total_marks: marks,
        rooms: roomList,
        assign_invigilators: autoForm.assign_invigilators,
        auto_approve: autoForm.auto_approve,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(data.error || "Failed to generate conflict-free exam schedule.");
        return;
      }
      setShowAutoModal(false);
      setAutoErrors({});
      setStatusMessage({ type: "success", message: data.message || `Scheduled ${data.scheduled_count || 0} exam(s).` });
      await fetchExams();
    } catch {
      setModalError("Network error while generating exam schedules.");
    } finally {
      setIsSubmitting(false);
    }
  }, [autoForm, fetchExams]);

  const handleOpenResults = useCallback(async (exam: Exam) => {
    setSelectedExam(exam);
    setExamResultsData(null);
    setShowResultsModal(true);
    try {
      const [rRes, aRes] = await Promise.all([
        vpAcademicApi.get(`/exams/${exam.exam_id}/results`),
        vpAcademicApi.get(`/exams/${exam.exam_id}/analysis`),
      ]);
      const results = rRes.ok ? await rRes.json() : [];
      const analysis = aRes.ok ? await aRes.json() : null;
      setExamResultsData({
        results: Array.isArray(results) ? results : (results.results || []),
        analysis,
      });
    } catch {
      setExamResultsData({ results: [], analysis: null });
    }
  }, []);

  const handleAssignInvigilators = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam || isSubmitting) return;
    if (selectedInvigilatorIds.length === 0) {
      setModalError("Select at least one invigilator.");
      return;
    }
    setIsSubmitting(true);
    setModalError("");
    try {
      const res = await vpAcademicApi.post(`/exams/${selectedExam.exam_id}/invigilators`, {
        teacher_ids: selectedInvigilatorIds,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setShowInvigilatorModal(false);
        setSelectedInvigilatorIds([]);
        setStatusMessage({ type: "success", message: "Invigilators assigned successfully." });
        await fetchExams();
      } else {
        setModalError(data.error || "Failed to assign invigilators.");
      }
    } catch {
      setModalError("Failed to assign invigilators.");
    } finally {
      setIsSubmitting(false);
    }
  }, [selectedExam, selectedInvigilatorIds, isSubmitting, fetchExams]);

  const handleExportExams = useCallback(async () => {
    try {
      const res = await vpAcademicApi.get('/exams/export');
      const data = await res.json();
      const rows = Array.isArray(data) ? data : (data.results || exams);
      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const csv = [
        "Title,Type,Subject,Class,Date,Room,Duration,Total Marks,Status",
        ...rows.map((r: any) =>
          [
            r.title || r.exam?.title || "",
            r.exam_type || r.type || "",
            r.subject || r.class_subject?.subject?.subject_name || "",
            r.class || r.class_subject?.school_class?.class_name || "",
            r.exam_date ? new Date(r.exam_date).toLocaleDateString() : "",
            r.room || "",
            r.duration_minutes || "",
            r.total_marks || "",
            r.status || "",
          ].map(esc).join(",")
        )
      ].join("\n");
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `exam_schedules_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMessage({ type: "success", message: "Exam schedule exported to CSV." });
    } catch {
      setStatusMessage({ type: "error", message: "Failed to export exams." });
    }
  }, [exams]);

  const handleRecordNationalExam = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError("");
    const validation = validateForm(nationalForm as unknown as Record<string, unknown>, nationalExamValidators);
    setNationalErrors(validation.errors);
    if (!validation.isValid) {
      setModalError(Object.values(validation.errors)[0]);
      return;
    }
    const total = Number(nationalForm.total_candidates);
    const passed = Number(nationalForm.passed_count);
    setIsSubmitting(true);
    try {
      const res = await vpAcademicApi.post('/exams/national-results', {
        exam_name: nationalForm.exam_name.trim(),
        academic_year: nationalForm.academic_year.trim(),
        grade_level: Number(nationalForm.grade_level),
        total_candidates: total,
        passed_count: passed,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "National exam results recorded successfully." });
        setNationalForm(prev => ({ ...prev, total_candidates: "", passed_count: "" }));
        await fetchAllClassSubjects();
      } else {
        setModalError(data.error || "Failed to record national exam results.");
      }
    } catch {
      setModalError("Failed to record national exam results.");
    } finally {
      setIsSubmitting(false);
    }
  }, [nationalForm, fetchAllClassSubjects]);

  const handleApprove = useCallback(async (examId: number) => {
    try {
      const res = await vpAcademicApi.put(`/exams/${examId}/approve`, {});
      if (res.ok) {
        await fetchExams();
      }
    } catch (err) {
      console.error("Error approving exam:", err);
    }
  }, [fetchExams]);

  const handleDeleteExam = useCallback(async (examIds: number[]) => {
    if (!confirm(t.deleteExamConfirmation)) return;
    
    try {
      await Promise.all(
        examIds.map(id => vpAcademicApi.delete(`/exams/${id}`))
      );
      setStatusMessage({ type: "success", message: "Exam schedule deleted." });
      await fetchExams();
    } catch (err) {
      console.error("Error deleting exam:", err);
      setStatusMessage({ type: "error", message: t.failedDeleteExam });
    }
  }, [fetchExams, t]);

  const handleEditExam = useCallback((exam: Exam) => {
    setSelectedExam(exam);
    setModalError("");
    setExamErrors({});
    setFormData({
      title: exam.title,
      exam_type: exam.type,
      selected_class_subjects: [],
      exam_date: new Date(exam.exam_date).toISOString().split('T')[0],
      exam_time: "",
      duration_minutes: exam.duration_minutes.toString(),
      total_marks: exam.total_marks.toString(),
      room: "",
      invigilators: "",
      coordinator: ""
    });
    setShowEditModal(true);
  }, []);

  const handleUpdateExam = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam || isSubmitting) return;
    setModalError("");

    const validation = validateForm(formData as unknown as Record<string, unknown>, examEditValidators);
    setExamErrors(validation.errors);
    if (!validation.isValid) {
      setModalError(Object.values(validation.errors)[0]);
      return;
    }

    const durationNum = Number(formData.duration_minutes);
    const marksNum = Number(formData.total_marks);

    setIsSubmitting(true);
    try {
      const res = await vpAcademicApi.put(`/exams/${selectedExam.exam_id}`, {
        title: formData.title.trim(),
        exam_type: formData.exam_type,
        exam_date: formData.exam_date,
        duration_minutes: durationNum,
        total_marks: marksNum
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || errorData.message || "Failed to update exam");
      }

      setShowEditModal(false);
      setSelectedExam(null);
      setExamErrors({});
      setStatusMessage({ type: "success", message: "Exam schedule updated successfully." });
      await fetchExams();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to update exam";
      console.error("Error updating exam:", err);
      setModalError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  }, [selectedExam, formData, fetchExams, isSubmitting]);

  // ==================== COMPUTED VALUES ====================
  const filteredExams = useMemo(() => {
    return exams.filter(exam => {
      const matchesSearch = !searchQuery || 
        exam.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        exam.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        exam.class.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesStatus = !statusFilter || exam.status === statusFilter;
      const isAuto = Boolean(exam.coordinator?.toLowerCase().includes("auto exam scheduler"));
      const matchesSource = !sourceFilter || (sourceFilter === "auto" ? isAuto : !isAuto);
      
      return matchesSearch && matchesStatus && matchesSource;
    });
  }, [exams, searchQuery, statusFilter, sourceFilter]);

  const examsByGrade = useMemo(() => {
    const grouped = filteredExams.reduce((acc: Record<string, Record<string, Exam[]>>, exam: Exam) => {
      const gradeMatch = exam.class?.match(/Grade (\d+)/);
      const grade = gradeMatch ? gradeMatch[1] : 'Other';
      const department = exam.subject_department || getDepartmentFromSubject(exam.subject);
      
      if (!acc[grade]) acc[grade] = {};
      if (!acc[grade][department]) acc[grade][department] = [];
      acc[grade][department].push(exam);
      
      return acc;
    }, {});

    Object.keys(grouped).forEach(grade => {
      Object.keys(grouped[grade]).forEach(department => {
        grouped[grade][department].sort((a, b) => {
          const dateA = new Date(a.exam_date);
          const dateB = new Date(b.exam_date);
          
          if (dateA.getTime() !== dateB.getTime()) {
            return dateA.getTime() - dateB.getTime();
          }
          
          const timeA = a.exam_time || '00:00';
          const timeB = b.exam_time || '00:00';
          return timeA.localeCompare(timeB);
        });
      });
    });

    return grouped;
  }, [filteredExams]);

  const sortedGrades = useMemo(() => {
    return Object.keys(examsByGrade).sort((a: string, b: string) => {
      const gradeA = parseInt(a) || 99;
      const gradeB = parseInt(b) || 99;
      return gradeA - gradeB;
    });
  }, [examsByGrade]);

  const sortedDepartments = useMemo(() => {
    return (departments: string[]) => {
      return departments.sort((a: string, b: string) => {
        const order = { 'Natural': 1, 'Social': 2, 'General': 3 };
        const orderA = order[a as keyof typeof order] || 99;
        const orderB = order[b as keyof typeof order] || 99;
        return orderA - orderB;
      });
    };
  }, []);

  // Calculate stats
  const totalExams = exams.length;
  const autoScheduledCount = exams.filter(e => e.coordinator?.toLowerCase().includes("auto exam scheduler")).length;
  const manualScheduledCount = totalExams - autoScheduledCount;
  const pendingApprovals = exams.filter(e => e.status === 'PENDING_APPROVAL' || e.status === 'DRAFT').length;
  const completedExams = exams.filter(e => e.status === 'COMPLETED').length;
  const upcomingExams = exams.filter(e => new Date(e.exam_date) > new Date()).length;

  // ==================== MAIN RENDER ====================
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-slate-900 dark:text-white">Exam Scheduler &amp; Examinations</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Generate conflict-free exam schedules automatically or create manually, assign invigilators, and analyze results
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExams}
            className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => { setModalError(""); setAutoErrors({}); setShowAutoModal(true); }}
            className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            ⚡ Auto-Schedule Exams
          </button>
          <button
            type="button"
            onClick={() => { setModalError(""); setExamErrors({}); setShowCreateModal(true); }}
            className="rounded-xl border border-teal-600 text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-900/20 px-4 py-2 text-xs font-semibold hover:bg-teal-100"
          >
            + {t.createExam}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className={`rounded-xl px-4 py-2.5 text-sm border ${
          statusMessage.type === "success"
            ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800"
            : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800"
        }`}>
          {statusMessage.message}
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 p-1 border border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setActiveExamTab("schedules")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            activeExamTab === "schedules"
              ? "bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          Exam Schedules ({totalExams})
        </button>
        <button
          type="button"
          onClick={() => setActiveExamTab("national")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            activeExamTab === "national"
              ? "bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          National Exam Results &amp; Comparison
        </button>
      </div>

      {activeExamTab === "national" ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
          <form onSubmit={handleRecordNationalExam} noValidate className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700 space-y-3.5">
            <h2 className="text-slate-900 dark:text-white">Record National Exam Results</h2>
            {modalError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{modalError}</div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">Exam Name *</label>
              <input type="text" value={nationalForm.exam_name} onChange={e => setNationalForm({ ...nationalForm, exam_name: e.target.value })} onBlur={() => handleNationalBlur("exam_name")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
              {nationalErrors.exam_name && <p className="mt-1 text-xs text-rose-600">{nationalErrors.exam_name}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Academic Year *</label>
                <input type="text" value={nationalForm.academic_year} onChange={e => setNationalForm({ ...nationalForm, academic_year: e.target.value })} onBlur={() => handleNationalBlur("academic_year")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                {nationalErrors.academic_year && <p className="mt-1 text-xs text-rose-600">{nationalErrors.academic_year}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Grade Level</label>
                <select value={nationalForm.grade_level} onChange={e => setNationalForm({ ...nationalForm, grade_level: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm">
                  <option value="10">Grade 10</option>
                  <option value="12">Grade 12</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Total Candidates *</label>
                <input type="number" min={1} value={nationalForm.total_candidates} onChange={e => setNationalForm({ ...nationalForm, total_candidates: e.target.value })} onBlur={() => handleNationalBlur("total_candidates")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                {nationalErrors.total_candidates && <p className="mt-1 text-xs text-rose-600">{nationalErrors.total_candidates}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Passed Count *</label>
                <input type="number" min={0} value={nationalForm.passed_count} onChange={e => setNationalForm({ ...nationalForm, passed_count: e.target.value })} onBlur={() => handleNationalBlur("passed_count")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                {nationalErrors.passed_count && <p className="mt-1 text-xs text-rose-600">{nationalErrors.passed_count}</p>}
              </div>
            </div>
            <button type="submit" disabled={isSubmitting} className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
              {isSubmitting ? "Saving..." : "Save National Exam Report"}
            </button>
          </form>

          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
              <h2 className="text-slate-900 dark:text-white">Year-over-Year National Exam Comparison</h2>
            </div>
            {nationalComparison.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No national exam comparison records found yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead className="bg-slate-50 dark:bg-slate-700/70">
                    <tr className="text-left">
                      <th className="px-5">Exam</th>
                      <th className="px-5">Year</th>
                      <th className="px-5">Grade</th>
                      <th className="px-5">Candidates</th>
                      <th className="px-5">Pass Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {nationalComparison.map((row: any, idx: number) => (
                      <tr key={row.exam_report_id || idx}>
                        <td className="px-5 text-sm font-medium">{row.exam_name}</td>
                        <td className="px-5 text-xs">{row.academic_year}</td>
                        <td className="px-5 text-xs">Grade {row.grade_level}</td>
                        <td className="px-5 text-xs">{row.passed_count} / {row.total_candidates}</td>
                        <td className="px-5 text-sm font-bold text-teal-700 dark:text-teal-300">{row.pass_rate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
      {/* Schedule Overview Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.totalExams}</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">{totalExams}</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
          <p className="text-xs text-slate-500 dark:text-slate-400">System Auto-Scheduled</p>
          <p className="text-xl font-bold text-teal-700 dark:text-teal-300 mt-1">{autoScheduledCount}</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
          <p className="text-xs text-slate-500 dark:text-slate-400">Manual Schedules</p>
          <p className="text-xl font-bold text-indigo-700 dark:text-indigo-300 mt-1">{manualScheduledCount}</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pending / Draft</p>
          <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">{pendingApprovals}</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.upcoming}</p>
          <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{upcomingExams}</p>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="mb-6 rounded-xl bg-red-50 border border-red-200 dark:bg-red-900/30 dark:border-red-800 p-4" role="alert">
          <div className="flex items-center">
            <svg className="h-5 w-5 text-red-600 dark:text-red-400" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
            <p className="ml-3 text-sm text-red-800 dark:text-red-300">{error}</p>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="mb-6 flex flex-wrap gap-4 items-center">
        <div className="flex-1 min-w-[200px]">
          <input
            type="text"
            placeholder={t.searchExams}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none dark:text-white"
        >
          <option value="">{t.allStatuses}</option>
          {EXAM_STATUSES.map((status) => (
            <option key={status} value={status}>{formatStatus(status, t)}</option>
          ))}
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as "" | "auto" | "manual")}
          className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none dark:text-white"
        >
          <option value="">All Schedule Types</option>
          <option value="auto">System Auto-Scheduled</option>
          <option value="manual">Manually Created</option>
        </select>
        {(searchQuery || statusFilter || sourceFilter) && (
          <button
            onClick={() => { setSearchQuery(""); setStatusFilter(""); setSourceFilter(""); }}
            className="rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            {t.clear}
          </button>
        )}
      </div>

      {/* Render exams */}
      {loading ? (
        <div className="flex items-center justify-center py-12" role="status" aria-live="polite">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-600 dark:border-orange-400 border-t-transparent" aria-label={t.loadingExams} />
        </div>
      ) : filteredExams.length === 0 ? (
        <div className="rounded-2xl bg-white p-12 text-center shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
          <p className="text-slate-500 dark:text-slate-300">
            {searchQuery || statusFilter ? t.noTeachersMatchFilters : t.noExamsAvailable}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {sortedGrades.map((grade) => (
            <div key={grade} className="rounded-2xl bg-white shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700 overflow-hidden">
              <div className="bg-orange-50 dark:bg-orange-900/30 px-6 py-4 border-b border-orange-100 dark:border-orange-800">
                <h2 className="text-lg font-semibold text-orange-900 dark:text-orange-300">{grade === "Other" ? t.other : `${t.grade} ${grade}`}</h2>
              </div>
              <div className="space-y-6 p-6">
                {sortedDepartments(Object.keys(examsByGrade[grade] || {})).map((department) => (
                  <div key={department}>
                    <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">{department}</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="text-left border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:bg-slate-700/50 dark:text-slate-400">
                            <th className="px-6 py-4 font-semibold">{t.examTitle}</th>
                            <th className="px-6 py-4 font-semibold">{t.examType}</th>
                            <th className="px-6 py-4 font-semibold">{t.subjectLabel}</th>
                            <th className="px-6 py-4 font-semibold">{t.examDate}</th>
                            <th className="px-6 py-4 font-semibold">{t.examTime}</th>
                            <th className="px-6 py-4 font-semibold">{t.room}</th>
                            <th className="px-6 py-4 font-semibold">{t.durationMinutes}</th>
                            <th className="px-6 py-4 font-semibold">{t.status}</th>
                            <th className="px-6 py-4 text-right font-semibold">{t.actions}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                          {(examsByGrade[grade][department] || []).map((exam: Exam) => {
                            const gradeMatch = exam.class?.match(/Grade (\d+)/);
                            const gradeNumber = gradeMatch ? gradeMatch[1] : 'Other';
                            return (
                              <tr key={exam.exam_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
                                <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{exam.title}</td>
                                <td className="px-6 py-4">
                                  <span className="rounded-full bg-purple-50 dark:bg-purple-900/30 px-3 py-1 text-xs font-medium text-purple-700 dark:text-purple-300">
                                    {formatExamType(exam.type, t)}
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">{exam.subject}</td>
                                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">{formatDate(exam.exam_date, language)}</td>
                                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                                  {exam.exam_time ? (exam.exam_time.includes("T") ? new Date(exam.exam_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : exam.exam_time) : "-"}
                                </td>
                                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                                  {exam.room || "-"}
                                  {exam.invigilators && exam.invigilators.length > 0 && (
                                    <span className="block text-[11px] text-teal-700 dark:text-teal-300">
                                      Invig: {exam.invigilators.join(", ")}
                                    </span>
                                  )}
                                </td>
                                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">{exam.duration_minutes} {t.minutesShort}</td>
                                <td className="px-6 py-4">
                                  <span className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusColor(exam.status)}`}>
                                    {formatStatus(exam.status, t)}
                                  </span>
                                </td>
                                <td className="px-6 py-4">
                                  <div className="flex flex-wrap gap-1.5 justify-end">
                                    {exam.status !== "APPROVED" && exam.status !== "COMPLETED" && (
                                      <button
                                        onClick={() => handleApprove(exam.exam_id)}
                                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                                      >
                                        Approve
                                      </button>
                                    )}
                                    <button
                                      onClick={() => {
                                        setSelectedExam(exam);
                                        setSelectedInvigilatorIds([]);
                                        setModalError("");
                                        setShowInvigilatorModal(true);
                                      }}
                                      className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-slate-50"
                                    >
                                      Invigilators
                                    </button>
                                    <button
                                      onClick={() => handleEditExam(exam)}
                                      className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-600 transition"
                                      aria-label={`${t.editExamLabel} ${exam.title}`}
                                    >
                                      {t.edit}
                                    </button>
                                    <button
                                      onClick={() => handleOpenResults(exam)}
                                      className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-600 transition"
                                      aria-label={`${t.viewExamResultsLabel} ${exam.title}`}
                                    >
                                      {t.viewResults}
                                    </button>
                                    <button
                                      onClick={() => handleDeleteExam([exam.exam_id])}
                                      className="rounded-lg bg-red-50 dark:bg-red-900/30 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 transition"
                                      aria-label={`${t.deleteExamLabel} ${exam.title}`}
                                    >
                                      {t.delete}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ==================== MODALS ==================== */}
      {/* Create Exam Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="create-modal-title">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-6 flex items-center justify-between">
              <h2 id="create-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">{t.createExam}</h2>
              <button
                onClick={() => { setShowCreateModal(false); resetFormData(); }}
                className="rounded-lg p-2 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleCreateExam} noValidate className="space-y-4">
              {modalError && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {modalError}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="exam-title" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.examTitle} *</label>
                  <input
                    id="exam-title"
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                    onBlur={() => handleExamBlur("title")}
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                    placeholder={t.examTitle}
                  />
                  {examErrors.title && <p className="mt-1 text-xs text-rose-600">{examErrors.title}</p>}
                </div>
                <div>
                  <label htmlFor="exam-date" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.examDate} *</label>
                  <input
                    id="exam-date"
                    type="date"
                    value={formData.exam_date}
                    onChange={(e) => setFormData(prev => ({ ...prev, exam_date: e.target.value }))}
                    onBlur={() => handleExamBlur("exam_date")}
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  />
                  {examErrors.exam_date && <p className="mt-1 text-xs text-rose-600">{examErrors.exam_date}</p>}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="exam-time" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.examTime} *</label>
                  <input
                    id="exam-time"
                    type="time"
                    value={formData.exam_time}
                    onChange={(e) => setFormData(prev => ({ ...prev, exam_time: e.target.value }))}
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="exam-duration" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.durationMinutes} *</label>
                  <input
                    id="exam-duration"
                    type="number"
                    value={formData.duration_minutes}
                    onChange={(e) => setFormData(prev => ({ ...prev, duration_minutes: e.target.value }))}
                    onBlur={() => handleExamBlur("duration_minutes")}
                    required
                    min="1"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                    placeholder="60"
                  />
                  {examErrors.duration_minutes && <p className="mt-1 text-xs text-rose-600">{examErrors.duration_minutes}</p>}
                </div>
                <div>
                  <label htmlFor="exam-room" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.room} *</label>
                  <input
                    id="exam-room"
                    type="text"
                    value={formData.room}
                    onChange={(e) => setFormData(prev => ({ ...prev, room: e.target.value }))}
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                    placeholder="Room 101"
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="exam-marks" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.totalMarks} *</label>
                  <input
                    id="exam-marks"
                    type="number"
                    value={formData.total_marks}
                    onChange={(e) => setFormData(prev => ({ ...prev, total_marks: e.target.value }))}
                    onBlur={() => handleExamBlur("total_marks")}
                    required
                    min="1"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                    placeholder="100"
                  />
                  {examErrors.total_marks && <p className="mt-1 text-xs text-rose-600">{examErrors.total_marks}</p>}
                </div>
                <div>
                  <label htmlFor="exam-coordinator" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.coordinator}</label>
                  <input
                    id="exam-coordinator"
                    type="text"
                    value={formData.coordinator}
                    onChange={(e) => setFormData(prev => ({ ...prev, coordinator: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                    placeholder="Dr. Smith"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="exam-invigilators" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.invigilators}</label>
                <input
                  id="exam-invigilators"
                  type="text"
                  value={formData.invigilators}
                  onChange={(e) => setFormData(prev => ({ ...prev, invigilators: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  placeholder="Teacher A, Teacher B"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t.selectClassSubjects} *</label>
                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                  <div className="max-h-48 overflow-y-auto">
                    {(() => {
                      const groupedBySubject = classSubjects.reduce((acc: Record<string, Record<string, Record<string, ClassSubject[]>>>, cs) => {
                        const subjectName = cs.subject?.subject_name || 'Unknown';
                        const gradeMatch = cs.school_class?.class_name?.match(/Grade (\d+)/);
                        const grade = gradeMatch ? gradeMatch[1] : 'Other';
                        const department = cs.subject?.department || getDepartmentFromSubject(cs.subject?.subject_name || '');
                        
                        if (!acc[subjectName]) acc[subjectName] = {};
                        if (!acc[subjectName][grade]) acc[subjectName][grade] = {};
                        if (!acc[subjectName][grade][department]) acc[subjectName][grade][department] = [];
                        acc[subjectName][grade][department].push(cs);
                        return acc;
                      }, {});

                      const sortedSubjects = Object.keys(groupedBySubject).sort();

                      return sortedSubjects.length === 0 ? (
                        <div className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-300">
                          {t.noSubjectsRegistered}
                        </div>
                      ) : (
                        sortedSubjects.map((subjectName) => (
                          <div key={subjectName} className="border-b border-slate-200 dark:border-slate-700 last:border-b-0">
                            <div className="bg-orange-50 dark:bg-orange-900/30 px-4 py-2 font-semibold text-orange-900 dark:text-orange-300 text-sm">
                              {subjectName}
                            </div>
                            {Object.keys(groupedBySubject[subjectName])
                              .sort((a, b) => parseInt(a) - parseInt(b))
                              .map((grade) => (
                                <div key={grade}>
                                  {Object.keys(groupedBySubject[subjectName][grade])
                                    .sort((a, b) => {
                                      const order = { 'Natural': 1, 'Social': 2, 'General': 3 };
                                      const orderA = order[a as keyof typeof order] || 99;
                                      const orderB = order[b as keyof typeof order] || 99;
                                      return orderA - orderB;
                                    })
                                    .map((department) => {
                                      const classSubjectsInGroup = groupedBySubject[subjectName][grade][department];
                                      const allIds = classSubjectsInGroup.map(cs => cs.class_subject_id);
                                      const allSelected = allIds.every(id => formData.selected_class_subjects.includes(id));
                                      const someSelected = allIds.some(id => formData.selected_class_subjects.includes(id));
                                      
                                      return (
                                        <div key={department} className="border-b border-slate-100 dark:border-slate-700 last:border-b-0 px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700/50">
                                          <div className="flex items-center gap-3">
                                            <input
                                              type="checkbox"
                                              id={`group-${subjectName}-${grade}-${department}`}
                                              checked={allSelected}
                                              ref={el => {
                                                if (el && someSelected && !allSelected) {
                                                  el.indeterminate = true;
                                                }
                                              }}
                                              onChange={() => {
                                                if (allSelected) {
                                                  setFormData(prev => ({
                                                    ...prev,
                                                    selected_class_subjects: prev.selected_class_subjects.filter(id => !allIds.includes(id))
                                                  }));
                                                } else {
                                                  setFormData(prev => ({
                                                    ...prev,
                                                    selected_class_subjects: [...new Set([...prev.selected_class_subjects, ...allIds])]
                                                  }));
                                                }
                                              }}
                                              className="rounded border-slate-300 dark:border-slate-600 text-orange-600 focus:ring-orange-500 dark:bg-slate-700"
                                            />
                                            <label
                                              htmlFor={`group-${subjectName}-${grade}-${department}`}
                                              className="flex-1 cursor-pointer text-sm text-slate-700 dark:text-slate-300"
                                            >
                                              {subjectName} {grade} {department}
                                            </label>
                                            <span className="text-xs text-slate-500 dark:text-slate-400">
                                              {classSubjectsInGroup.length} {t.classCount}
                                            </span>
                                          </div>
                                        </div>
                                      );
                                    })}
                                </div>
                              ))}
                          </div>
                        ))
                      );
                    })()}
                  </div>
                </div>
                {examErrors.selected_class_subjects && (
                  <p className="mt-1 text-xs text-rose-600">{examErrors.selected_class_subjects}</p>
                )}
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {formData.selected_class_subjects.length} {t.students} {t.selectClassSubjects}
                </p>
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowCreateModal(false); resetFormData(); }}
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? t.loading : t.createExam}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Exam Modal */}
      {showEditModal && selectedExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-modal-title">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-6 flex items-center justify-between">
              <h2 id="edit-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">{t.edit} {t.examinations}</h2>
              <button
                onClick={() => { setShowEditModal(false); setSelectedExam(null); setExamErrors({}); }}
                className="rounded-lg p-2 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleUpdateExam} noValidate className="space-y-4">
              {modalError && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {modalError}
                </div>
              )}
              <div>
                <label htmlFor="edit-exam-title" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.examTitle} *</label>
                <input
                  id="edit-exam-title"
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                  onBlur={() => handleExamBlur("title")}
                  required
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  placeholder={t.examTitle}
                />
                {examErrors.title && <p className="mt-1 text-xs text-rose-600">{examErrors.title}</p>}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="edit-exam-date" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.examDate} *</label>
                  <input
                    id="edit-exam-date"
                    type="date"
                    value={formData.exam_date}
                    onChange={(e) => setFormData(prev => ({ ...prev, exam_date: e.target.value }))}
                    onBlur={() => handleExamBlur("exam_date")}
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  />
                  {examErrors.exam_date && <p className="mt-1 text-xs text-rose-600">{examErrors.exam_date}</p>}
                </div>
                <div>
                  <label htmlFor="edit-exam-duration" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.durationMinutes} *</label>
                  <input
                    id="edit-exam-duration"
                    type="number"
                    value={formData.duration_minutes}
                    onChange={(e) => setFormData(prev => ({ ...prev, duration_minutes: e.target.value }))}
                    onBlur={() => handleExamBlur("duration_minutes")}
                    required
                    min="1"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                    placeholder="60"
                  />
                  {examErrors.duration_minutes && <p className="mt-1 text-xs text-rose-600">{examErrors.duration_minutes}</p>}
                </div>
              </div>
              <div>
                <label htmlFor="edit-exam-marks" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.totalMarks} *</label>
                <input
                  id="edit-exam-marks"
                  type="number"
                  value={formData.total_marks}
                  onChange={(e) => setFormData(prev => ({ ...prev, total_marks: e.target.value }))}
                  onBlur={() => handleExamBlur("total_marks")}
                  required
                  min="1"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  placeholder="100"
                />
                {examErrors.total_marks && <p className="mt-1 text-xs text-rose-600">{examErrors.total_marks}</p>}
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowEditModal(false); setSelectedExam(null); setExamErrors({}); }}
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? t.loading : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Results Modal (Real Backend Results & Analysis) */}
      {showResultsModal && selectedExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="results-modal-title">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto dark:bg-slate-800">
            <div className="mb-5 flex items-center justify-between">
              <h2 id="results-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">{t.viewResults} - {selectedExam.title}</h2>
              <button
                onClick={() => setShowResultsModal(false)}
                className="rounded-lg p-2 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            {!examResultsData ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading real exam results &amp; analytics...</p>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-700/50 p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.totalStudents}</p>
                    <p className="text-xl font-bold text-slate-900 dark:text-white">
                      {examResultsData.analysis?.total_students ?? examResultsData.results.length}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-700/50 p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.passRate}</p>
                    <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                      {examResultsData.analysis?.pass_rate ?? 0}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-700/50 p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.averageScore}</p>
                    <p className="text-xl font-bold text-teal-700 dark:text-teal-300">
                      {examResultsData.analysis?.average_score ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-700/50 p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Highest Score</p>
                    <p className="text-xl font-bold text-slate-900 dark:text-white">
                      {examResultsData.analysis?.highest_score ?? 0}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-2">Student Scores</h3>
                  {examResultsData.results.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">No graded submissions recorded for this exam yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {examResultsData.results.map((r: any, i: number) => (
                        <div key={r.result_id || i} className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-700/50 px-4 py-2">
                          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                            {r.student?.user?.full_name || r.student_name || `Student #${r.student_id}`}
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{Number(r.score || 0)}</span>
                            <span className="rounded-full bg-teal-50 dark:bg-teal-900/30 px-2 py-0.5 text-xs font-semibold text-teal-700 dark:text-teal-300">
                              {r.letter_grade || "-"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowResultsModal(false)}
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {t.close}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportExams}
                    className="flex-1 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    Export CSV
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Auto-Schedule Exams Modal */}
      {showAutoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Automatic Conflict-Free Exam Scheduler</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Generates conflict-free schedules across weekdays, rooms, classes, and invigilators.
            </p>
            {modalError && (
              <div className="mt-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{modalError}</div>
            )}
            <form onSubmit={handleAutoSchedule} noValidate className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Exam Prefix Title</label>
                  <input type="text" value={autoForm.title_prefix} onChange={e => setAutoForm({ ...autoForm, title_prefix: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Exam Type *</label>
                  <select value={autoForm.exam_type} onChange={e => setAutoForm({ ...autoForm, exam_type: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm">
                    {EXAM_TYPES.map(et => <option key={et} value={et}>{et}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Window Start Date *</label>
                  <input type="date" required value={autoForm.start_date} onChange={e => setAutoForm({ ...autoForm, start_date: e.target.value })} onBlur={() => handleAutoBlur("start_date")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {autoErrors.start_date && <p className="mt-1 text-xs text-rose-600">{autoErrors.start_date}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Window End Date *</label>
                  <input type="date" required value={autoForm.end_date} onChange={e => setAutoForm({ ...autoForm, end_date: e.target.value })} onBlur={() => handleAutoBlur("end_date")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {autoErrors.end_date && <p className="mt-1 text-xs text-rose-600">{autoErrors.end_date}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Slots Per Day</label>
                  <select value={autoForm.slots_per_day} onChange={e => setAutoForm({ ...autoForm, slots_per_day: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm">
                    <option value={1}>1 Slot (Morning)</option>
                    <option value={2}>2 Slots (Morning + Afternoon)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Duration (Minutes) *</label>
                  <input type="number" min={15} max={360} value={autoForm.duration_minutes} onChange={e => setAutoForm({ ...autoForm, duration_minutes: e.target.value })} onBlur={() => handleAutoBlur("duration_minutes")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {autoErrors.duration_minutes && <p className="mt-1 text-xs text-rose-600">{autoErrors.duration_minutes}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Morning Slot Time</label>
                  <input type="time" value={autoForm.first_slot_time} onChange={e => setAutoForm({ ...autoForm, first_slot_time: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Total Marks *</label>
                  <input type="number" min={1} max={500} value={autoForm.total_marks} onChange={e => setAutoForm({ ...autoForm, total_marks: e.target.value })} onBlur={() => handleAutoBlur("total_marks")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {autoErrors.total_marks && <p className="mt-1 text-xs text-rose-600">{autoErrors.total_marks}</p>}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Available Rooms (comma-separated) *</label>
                <input type="text" value={autoForm.rooms} onChange={e => setAutoForm({ ...autoForm, rooms: e.target.value })} onBlur={() => handleAutoBlur("rooms")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                {autoErrors.rooms && <p className="mt-1 text-xs text-rose-600">{autoErrors.rooms}</p>}
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={autoForm.assign_invigilators} onChange={e => setAutoForm({ ...autoForm, assign_invigilators: e.target.checked })} />
                  Auto-assign conflict-free invigilators
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={autoForm.auto_approve} onChange={e => setAutoForm({ ...autoForm, auto_approve: e.target.checked })} />
                  Approve generated schedules immediately
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => { setShowAutoModal(false); setAutoErrors({}); }} className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-semibold">Cancel</button>
                <button type="submit" disabled={isSubmitting} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
                  {isSubmitting ? "Scheduling..." : "Generate Exam Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Invigilators Modal */}
      {showInvigilatorModal && selectedExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Assign Invigilators</h2>
            <p className="text-xs text-slate-500 mt-0.5">{selectedExam.title}</p>
            {modalError && (
              <div className="mt-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{modalError}</div>
            )}
            <form onSubmit={handleAssignInvigilators} className="mt-4 space-y-3">
              <div className="max-h-56 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-700">
                {teachersList.map((teacher) => {
                  const checked = selectedInvigilatorIds.includes(teacher.teacher_id);
                  return (
                    <label key={teacher.teacher_id} className="flex items-center gap-3 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedInvigilatorIds((prev) =>
                            checked ? prev.filter((id) => id !== teacher.teacher_id) : [...prev, teacher.teacher_id]
                          )
                        }
                      />
                      <span className="font-medium text-slate-800 dark:text-slate-200">{teacher.user?.full_name || `Teacher #${teacher.teacher_id}`}</span>
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowInvigilatorModal(false)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-semibold">Cancel</button>
                <button type="submit" disabled={isSubmitting || selectedInvigilatorIds.length === 0} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
                  {isSubmitting ? "Assigning..." : "Assign Selected"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
