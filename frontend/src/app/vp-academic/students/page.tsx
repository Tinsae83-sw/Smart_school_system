"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { vpAcademicApi } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAcademicTranslations } from "@/translations/vp-academic";
import { Users, UserRound, Link, Building2 } from "lucide-react";

type Student = {
  student_id: number;
  student_number: string;
  enrollment_date: string;
  gender: string | null;
  user: {
    user_id: number;
    full_name: string;
    email: string;
    phone_number?: string | null;
    is_active: boolean;
  };
  current_class: {
    class_id: number;
    class_name: string;
  } | null;
};

type SchoolClass = {
  class_id: number;
  class_name: string;
  academic_year: string;
  students_count?: number;
};

type AcademicOptions = {
  grade_levels: number[];
  sections: string[];
  classes: { class_id: number; class_name: string; grade: string; section: string }[];
  departments: { department_id: number; name: string; code: string }[];
};

const EMPTY_REGISTER = {
  first_name: "",
  last_name: "",
  email: "",
  phone_number: "",
  gender: "MALE",
  grade_level: "9",
  date_of_birth: "",
  guardian_name: "",
  guardian_email: "",
  guardian_phone: "",
  relationship: "PARENT",
  terms_agreed: true,
};

export default function StudentsPage() {
  const { language } = useLanguage();
  const t = vpAcademicTranslations[language];
  const [students, setStudents] = useState<Student[]>([]);
  const [groupedStudents, setGroupedStudents] = useState<Record<string, Student[]>>({});
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [academicOptions, setAcademicOptions] = useState<AcademicOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"students" | "parents">("students");
  const [parentRelationships, setParentRelationships] = useState<any[]>([]);
  const [loadingParents, setLoadingParents] = useState(false);
  const [gradeFilter, setGradeFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [modalError, setModalError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fetchDataRef = useRef<{ isFetching: boolean }>({ isFetching: false });

  // Register Student Modal
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerForm, setRegisterForm] = useState({ ...EMPTY_REGISTER });

  // Bulk Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState("");

  // Promote Modal
  const [showPromoteModal, setShowPromoteModal] = useState(false);
  const [promoteForm, setPromoteForm] = useState({
    from_grade: "9",
    to_grade: "10",
    academic_year: String(new Date().getFullYear()),
  });

  // Edit / Class Assignment Modal
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editForm, setEditForm] = useState({
    full_name: "",
    email: "",
    phone_number: "",
    class_id: "",
    gender: "MALE",
  });

  // Student History Modal
  const [historyStudent, setHistoryStudent] = useState<Student | null>(null);
  const [historyData, setHistoryData] = useState<any>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const fetchData = useCallback(async () => {
    if (fetchDataRef.current.isFetching) return;
    fetchDataRef.current.isFetching = true;
    setLoading(true);
    try {
      const url = gradeFilter ? `/students?grade_level=${gradeFilter}` : "/students";
      const [studentsRes, classesRes, academicOptionsRes] = await Promise.all([
        vpAcademicApi.get(url),
        vpAcademicApi.get(`/../admin/classes`),
        vpAcademicApi.get("/students/academic-options"),
      ]);

      if (studentsRes.ok) {
        const data = await studentsRes.json();
        setStudents(data.all || data);
        setGroupedStudents(data.grouped || {});
      }
      if (classesRes.ok) {
        const data = await classesRes.json();
        setClasses(data.classes || data);
      }
      if (academicOptionsRes.ok) {
        const data = await academicOptionsRes.json();
        setAcademicOptions(data);
      }
    } catch (error) {
      console.error("Failed to fetch students:", error);
      setStatusMessage({ type: "error", text: "Failed to load students." });
    } finally {
      setLoading(false);
      fetchDataRef.current.isFetching = false;
    }
  }, [gradeFilter]);

  const fetchParentRelationships = useCallback(async () => {
    setLoadingParents(true);
    try {
      const res = await vpAcademicApi.get("/parent-student-relationships");
      if (res.ok) {
        const data = await res.json();
        setParentRelationships(data);
      }
    } catch (error) {
      console.error("Failed to fetch parent relationships:", error);
    } finally {
      setLoadingParents(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (activeTab === "parents") {
      fetchParentRelationships();
    }
  }, [activeTab, fetchParentRelationships]);

  async function handleRegisterStudent(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setModalError("");

    if (registerForm.first_name.trim().length < 2 || registerForm.last_name.trim().length < 2) {
      setModalError("First name and last name must be at least 2 characters.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registerForm.email.trim())) {
      setModalError("Valid email address is required.");
      return;
    }
    if (registerForm.date_of_birth) {
      const dob = new Date(registerForm.date_of_birth);
      const minAge = new Date();
      minAge.setFullYear(minAge.getFullYear() - 12);
      if (dob > minAge) {
        setModalError("Student must be at least 12 years old.");
        return;
      }
    }
    if (!registerForm.terms_agreed) {
      setModalError("Please confirm terms & conditions agreement.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await vpAcademicApi.post("/students/register", {
        ...registerForm,
        grade_level: parseInt(registerForm.grade_level),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(data.error || "Failed to register student.");
        return;
      }
      setShowRegisterModal(false);
      setRegisterForm({ ...EMPTY_REGISTER });
      setStatusMessage({ type: "success", text: "Student registered successfully." });
      await fetchData();
    } catch (err) {
      console.error(err);
      setModalError("Failed to register student.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setModalError("");

    const lines = bulkCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setModalError("Enter at least one CSV line: Full Name, email@school.edu, Grade, Gender");
      return;
    }

    const parsedStudents = lines.map((line) => {
      const [full_name = "", email = "", grade = "", gender = "MALE"] = line.split(",").map((s) => s.trim());
      return {
        full_name,
        email,
        grade_level: grade ? parseInt(grade) : undefined,
        gender: gender.toUpperCase() === "FEMALE" ? "FEMALE" : "MALE",
      };
    });

    setIsSubmitting(true);
    try {
      const res = await vpAcademicApi.post("/students/bulk-import", { students: parsedStudents });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(data.error || "Bulk import failed.");
        return;
      }
      setShowImportModal(false);
      setBulkCsvText("");
      setStatusMessage({
        type: "success",
        text: `Imported ${data.count ?? 0} students.${data.errors?.length ? ` Skipped ${data.errors.length} invalid rows.` : ""}`,
      });
      await fetchData();
    } catch (err) {
      console.error(err);
      setModalError("Bulk import failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePromoteStudents(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setModalError("");
    if (promoteForm.from_grade === promoteForm.to_grade) {
      setModalError("Source grade and target grade must be different.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await vpAcademicApi.post("/students/promote", {
        from_grade: parseInt(promoteForm.from_grade),
        to_grade: parseInt(promoteForm.to_grade),
        academic_year: promoteForm.academic_year.trim(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(data.error || "Failed to promote students.");
        return;
      }
      setShowPromoteModal(false);
      setStatusMessage({ type: "success", text: `Promoted ${data.count ?? 0} students.` });
      await fetchData();
    } catch (err) {
      console.error(err);
      setModalError("Failed to promote students.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleEditStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStudent || isSubmitting) return;
    setModalError("");

    if (editForm.full_name.trim().length < 3) {
      setModalError("Full name must be at least 3 characters.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.email.trim())) {
      setModalError("Valid email address is required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await vpAcademicApi.put(`/students/${editingStudent.student_id}`, {
        full_name: editForm.full_name.trim(),
        email: editForm.email.trim(),
        phone_number: editForm.phone_number.trim() || null,
        class_id: editForm.class_id ? parseInt(editForm.class_id) : null,
        gender: editForm.gender,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(data.error || "Failed to update student.");
        return;
      }
      setEditingStudent(null);
      setStatusMessage({ type: "success", text: "Student details updated." });
      await fetchData();
    } catch (err) {
      console.error(err);
      setModalError("Failed to update student.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleArchiveStudent(student: Student) {
    if (!confirm(`Archive student "${student.user.full_name}"?`)) return;
    try {
      const res = await vpAcademicApi.put(`/students/${student.student_id}/archive`, {
        reason: "Archived by VP Academic",
      });
      if (res.ok) {
        setStatusMessage({ type: "success", text: `${student.user.full_name} archived.` });
        await fetchData();
      } else {
        setStatusMessage({ type: "error", text: "Unable to archive student." });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ type: "error", text: "Unable to archive student." });
    }
  }

  async function openHistory(student: Student) {
    setHistoryStudent(student);
    setLoadingHistory(true);
    setHistoryData(null);
    try {
      const res = await vpAcademicApi.get(`/students/${student.student_id}/history`);
      if (res.ok) {
        setHistoryData(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingHistory(false);
    }
  }

  // Filter students based on search query
  const filteredGroupedStudents = Object.entries(groupedStudents).reduce((acc, [className, classStudents]) => {
    const filtered = classStudents.filter((student) => {
      if (!searchQuery) return true;
      const query = searchQuery.toLowerCase();
      return (
        (student.user?.full_name ?? "").toLowerCase().includes(query) ||
        (student.user?.email ?? "").toLowerCase().includes(query) ||
        (student.student_number ?? "").toLowerCase().includes(query)
      );
    });
    if (filtered.length > 0) {
      acc[className] = filtered;
    }
    return acc;
  }, {} as Record<string, Student[]>);

  const totalStudents = students.filter((s) => s.user.is_active).length;
  const totalParents = parentRelationships.length;
  const totalLinkedStudents = parentRelationships.reduce((acc: number, parent: any) => acc + parent.students.length, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.studentsManagement}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.manageStudentEnrollment}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setModalError("");
              setShowImportModal(true);
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            Bulk Import
          </button>
          <button
            onClick={() => {
              setModalError("");
              setShowPromoteModal(true);
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            Promote Cohort
          </button>
          <button
            onClick={() => {
              setModalError("");
              setRegisterForm({ ...EMPTY_REGISTER });
              setShowRegisterModal(true);
            }}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            + Register Student
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            statusMessage.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-300"
          }`}
        >
          <span>{statusMessage.text}</span>
          <button onClick={() => setStatusMessage(null)} className="text-xs font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.totalStudents}</p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{totalStudents}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center">
              <Users className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.totalParents}</p>
              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">{totalParents}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center">
              <UserRound className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.linkedStudents}</p>
              <p className="text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1">{totalLinkedStudents}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center">
              <Link className="h-5 w-5 text-purple-600 dark:text-purple-400" />
            </div>
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.totalClasses}</p>
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                {academicOptions?.classes?.length || classes.length}
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center">
              <Building2 className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/60">
        <button
          onClick={() => setActiveTab("students")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            activeTab === "students"
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          {t.studentsTab}
        </button>
        <button
          onClick={() => setActiveTab("parents")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            activeTab === "parents"
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          {t.parentStudentRelationships}
        </button>
      </div>

      {activeTab === "students" ? (
        <>
          <div className="flex flex-wrap gap-3 items-center">
            <div className="flex-1 min-w-[200px]">
              <input
                type="text"
                placeholder={t.searchStudents}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-sm focus:border-emerald-500 focus:outline-none dark:bg-slate-800 dark:text-white"
              />
            </div>
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              <option value="">{t.allGrades}</option>
              <option value="9">Grade 9</option>
              <option value="10">Grade 10</option>
              <option value="11">Grade 11</option>
              <option value="12">Grade 12</option>
            </select>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
            </div>
          ) : (
            <div className="space-y-6">
              {Object.keys(filteredGroupedStudents).length === 0 ? (
                <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-12 text-center">
                  <div className="text-sm text-slate-400 dark:text-slate-500">
                    {searchQuery ? t.noStudentsMatchSearch : t.noStudentsFound}
                  </div>
                </div>
              ) : (
                Object.entries(filteredGroupedStudents).map(([className, classStudents]) => (
                  <div key={className} className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <div className="bg-slate-50 dark:bg-slate-700/50 px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{className}</h3>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {classStudents.length} {classStudents.length === 1 ? t.student : t.students}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <th className="px-5 py-3">{t.studentNumber}</th>
                            <th className="px-5 py-3">{t.name}</th>
                            <th className="px-5 py-3">{t.email}</th>
                            <th className="px-5 py-3">{t.gender}</th>
                            <th className="px-5 py-3">{t.enrollmentDate}</th>
                            <th className="px-5 py-3">{t.status}</th>
                            <th className="px-5 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                          {classStudents.map((student) => (
                            <tr key={student.student_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition">
                              <td className="px-5 py-3">
                                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">{student.student_number}</span>
                              </td>
                              <td className="px-5 py-3 text-sm font-medium text-slate-900 dark:text-white">{student.user.full_name}</td>
                              <td className="px-5 py-3 text-sm text-slate-600 dark:text-slate-400">{student.user.email}</td>
                              <td className="px-5 py-3 text-sm text-slate-600 dark:text-slate-400">{student.gender || "N/A"}</td>
                              <td className="px-5 py-3 text-sm text-slate-600 dark:text-slate-400">
                                {new Date(student.enrollment_date).toLocaleDateString()}
                              </td>
                              <td className="px-5 py-3">
                                <span
                                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                    student.user.is_active
                                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                      : "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                                  }`}
                                >
                                  {student.user.is_active ? t.active : t.inactive}
                                </span>
                              </td>
                              <td className="px-5 py-3 text-right">
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    onClick={() => openHistory(student)}
                                    className="rounded-lg border border-slate-200 dark:border-slate-600 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100"
                                  >
                                    History
                                  </button>
                                  <button
                                    onClick={() => {
                                      setEditingStudent(student);
                                      setModalError("");
                                      setEditForm({
                                        full_name: student.user.full_name,
                                        email: student.user.email,
                                        phone_number: student.user.phone_number || "",
                                        class_id: student.current_class?.class_id ? String(student.current_class.class_id) : "",
                                        gender: student.gender === "FEMALE" ? "FEMALE" : "MALE",
                                      });
                                    }}
                                    className="rounded-lg bg-blue-50 dark:bg-blue-900/30 px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => handleArchiveStudent(student)}
                                    className="rounded-lg bg-amber-50 dark:bg-amber-900/30 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-100"
                                  >
                                    Archive
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      ) : (
        <>
          {loadingParents ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
            </div>
          ) : (
            <div className="space-y-6">
              {parentRelationships.length === 0 ? (
                <div className="rounded-xl bg-white dark:bg-slate-800 p-12 text-center border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-400 dark:text-slate-500">{t.noParentStudentRelationships}</div>
                </div>
              ) : (
                parentRelationships.map((parent: any) => (
                  <div
                    key={parent.parent_id}
                    className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden"
                  >
                    <div className="bg-slate-50 dark:bg-slate-700/50 px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-start justify-between">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{parent.parent_name}</h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {parent.parent_email} · {parent.parent_phone || t.notProvided} ·{" "}
                          {parent.relationship?.toLowerCase() ?? "parent"}
                        </p>
                      </div>
                      <span className="bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 px-3 py-1 rounded-full text-xs font-semibold">
                        {parent.students.length} {parent.students.length === 1 ? "Student" : "Students"}
                      </span>
                    </div>
                    <div className="p-5">
                      {parent.students.length === 0 ? (
                        <div className="text-slate-400 text-sm">No students linked to this parent</div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-xs uppercase text-slate-500">
                                <th className="py-2.5 px-3">Student Name</th>
                                <th className="py-2.5 px-3">Student Number</th>
                                <th className="py-2.5 px-3">Grade</th>
                                <th className="py-2.5 px-3">Relationship</th>
                                <th className="py-2.5 px-3">Linked Date</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                              {parent.students.map((student: any) => (
                                <tr key={student.student_id}>
                                  <td className="py-2.5 px-3">
                                    <div className="font-medium text-slate-900 dark:text-white">{student.student_name}</div>
                                    <div className="text-xs text-slate-500">{student.student_email}</div>
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{student.student_number}</td>
                                  <td className="py-2.5 px-3">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                                      {student.grade}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 capitalize">
                                    {(student.relationship_to_parent ?? "N/A").toLowerCase()}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-500 text-xs">
                                    {new Date(student.linked_at).toLocaleDateString()}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}

      {/* Register Student Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Register New Student</h2>
              <button onClick={() => setShowRegisterModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            {modalError && <div className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{modalError}</div>}
            <form onSubmit={handleRegisterStudent} noValidate className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={registerForm.first_name}
                    onChange={(e) => setRegisterForm({ ...registerForm, first_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={registerForm.last_name}
                    onChange={(e) => setRegisterForm({ ...registerForm, last_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={registerForm.email}
                    onChange={(e) => setRegisterForm({ ...registerForm, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={registerForm.phone_number}
                    onChange={(e) => setRegisterForm({ ...registerForm, phone_number: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Gender *</label>
                  <select
                    value={registerForm.gender}
                    onChange={(e) => setRegisterForm({ ...registerForm, gender: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  >
                    <option value="MALE">MALE</option>
                    <option value="FEMALE">FEMALE</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Grade Level *</label>
                  <select
                    value={registerForm.grade_level}
                    onChange={(e) => setRegisterForm({ ...registerForm, grade_level: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  >
                    <option value="9">Grade 9</option>
                    <option value="10">Grade 10</option>
                    <option value="11">Grade 11</option>
                    <option value="12">Grade 12</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={registerForm.date_of_birth}
                    onChange={(e) => setRegisterForm({ ...registerForm, date_of_birth: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Guardian Name</label>
                  <input
                    type="text"
                    value={registerForm.guardian_name}
                    onChange={(e) => setRegisterForm({ ...registerForm, guardian_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Guardian Email</label>
                  <input
                    type="email"
                    value={registerForm.guardian_email}
                    onChange={(e) => setRegisterForm({ ...registerForm, guardian_email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Guardian Phone</label>
                  <input
                    type="text"
                    value={registerForm.guardian_phone}
                    onChange={(e) => setRegisterForm({ ...registerForm, guardian_phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={registerForm.terms_agreed}
                  onChange={(e) => setRegisterForm({ ...registerForm, terms_agreed: e.target.checked })}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Confirm student enrollment terms and guardianship verification.
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {isSubmitting ? "Registering..." : "Register Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Bulk Import Students (CSV)</h2>
              <button onClick={() => setShowImportModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <p className="mb-3 text-xs text-slate-500">
              One student per line: <code className="rounded bg-slate-100 px-1 py-0.5">Full Name, email@school.edu, Grade, MALE/FEMALE</code>
            </p>
            {modalError && <div className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{modalError}</div>}
            <form onSubmit={handleBulkImport} className="space-y-4">
              <textarea
                rows={6}
                value={bulkCsvText}
                onChange={(e) => setBulkCsvText(e.target.value)}
                placeholder="Abebe Kebede, abebe.k@school.edu, 10, MALE"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs dark:border-slate-600 dark:bg-slate-700 dark:text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Import Students
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Promote Cohort Modal */}
      {showPromoteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Promote Grade Cohort</h2>
              <button onClick={() => setShowPromoteModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            {modalError && <div className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{modalError}</div>}
            <form onSubmit={handlePromoteStudents} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">From Grade</label>
                  <select
                    value={promoteForm.from_grade}
                    onChange={(e) => setPromoteForm({ ...promoteForm, from_grade: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  >
                    <option value="9">Grade 9</option>
                    <option value="10">Grade 10</option>
                    <option value="11">Grade 11</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">To Grade</label>
                  <select
                    value={promoteForm.to_grade}
                    onChange={(e) => setPromoteForm({ ...promoteForm, to_grade: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  >
                    <option value="10">Grade 10</option>
                    <option value="11">Grade 11</option>
                    <option value="12">Grade 12</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Target Academic Year</label>
                <input
                  type="text"
                  value={promoteForm.academic_year}
                  onChange={(e) => setPromoteForm({ ...promoteForm, academic_year: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPromoteModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Promote Students
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Student / Class Assignment Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Edit Student & Class</h2>
              <button onClick={() => setEditingStudent(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            {modalError && <div className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{modalError}</div>}
            <form onSubmit={handleEditStudent} noValidate className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editForm.full_name}
                  onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Class Section</label>
                <select
                  value={editForm.class_id}
                  onChange={(e) => setEditForm({ ...editForm, class_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                >
                  <option value="">Unassigned</option>
                  {classes.map((cls) => (
                    <option key={cls.class_id} value={cls.class_id}>
                      {cls.class_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Gender *</label>
                <select
                  value={editForm.gender}
                  onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                >
                  <option value="MALE">MALE</option>
                  <option value="FEMALE">FEMALE</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Academic History Modal */}
      {historyStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Academic History: {historyStudent.user.full_name}
                </h2>
                <p className="text-xs text-slate-500">{historyStudent.student_number}</p>
              </div>
              <button onClick={() => setHistoryStudent(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            {loadingHistory ? (
              <div className="flex justify-center py-8">
                <div className="h-7 w-7 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-3 text-center">
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <p className="text-xs text-slate-500">Assignment Grades</p>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">{historyData?.grades?.length ?? 0}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <p className="text-xs text-slate-500">Attendance Logs</p>
                  <p className="text-2xl font-bold text-emerald-600">{historyData?.attendance?.length ?? 0}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <p className="text-xs text-slate-500">Saved Transcripts</p>
                  <p className="text-2xl font-bold text-sky-600">{historyData?.transcripts?.length ?? 0}</p>
                </div>
              </div>
            )}
            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setHistoryStudent(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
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
