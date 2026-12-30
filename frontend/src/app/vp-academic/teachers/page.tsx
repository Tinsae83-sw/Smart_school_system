"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { vpAcademicApi } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import EmailAutocompleteInput from "@/components/EmailAutocompleteInput";
import { vpAcademicTranslations } from "@/translations/vp-academic";
import { v, validateField, normalizePhone, type Validator } from "@/lib/validation";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";
import PersonNameFields from "@/components/PersonNameFields";
import PersonalInfoReadOnlyNotice from "@/components/PersonalInfoReadOnlyNotice";

type Teacher = {
  teacher_id: number;
  employee_id: string;
  department: string | null;
  degree_level: string | null;
  gender: string | null;
  age: number | null;
  experience_years: number | null;
  grade_levels: number[];
  subjects: string[];
  user: {
    user_id: number;
    full_name: string;
    first_name: string | null;
    middle_name: string | null;
    last_name: string | null;
    email: string;
    phone_number: string | null;
    is_active: boolean;
  };
};

type Department = {
  department_id: number;
  name: string;
  code: string;
};

type SchoolClass = {
  class_id: number;
  class_name: string;
  homeroom_teacher_id?: number | null;
};

const EMPTY_FORM = {
  first_name: "",
  middle_name: "",
  last_name: "",
  email: "",
  phone_number: "",
  department: "",
  degree_level: "BACHELOR",
  gender: "MALE",
  age: "",
  experience_years: "",
  grade_levels: [] as number[],
  subjects: [] as string[],
  employee_id: "",
};

export default function TeachersPage() {
  const { language } = useLanguage();
  const t = vpAcademicTranslations[language];
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [modalError, setModalError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fetchDataRef = useRef<{ isFetching: boolean }>({ isFetching: false });

  // Shared validators for the teacher form (blur + submit).
  const teacherValidators: Record<string, Validator[]> = {
    first_name: [v.required("First name"), v.name("First name"), v.maxLength(50, "First name")],
    middle_name: [v.required("Middle name"), v.name("Middle name"), v.maxLength(50, "Middle name")],
    last_name: [v.required("Last name"), v.name("Last name"), v.maxLength(50, "Last name")],
    email: [v.required("Email"), v.email("Email")],
    phone_number: [v.phone("Phone number")],
    employee_id: [v.required("Employee ID"), v.maxLength(50, "Employee ID")],
    department: [v.required("Department")],
    degree_level: [v.enum(["BACHELOR", "MASTER", "PHD", "DIPLOMA", "OTHER"], "Degree")],
    gender: [v.required("Gender"), v.enum(["MALE", "FEMALE"], "Gender")],
    age: [v.number({ label: "Age", integer: true, min: 21, max: 100 })],
    experience_years: [v.number({ label: "Experience years", integer: true, min: 0, max: 60 })],
  };

  function handleFieldBlur(field: string) {
    const rules = teacherValidators[field];
    if (!rules) return;
    const message = validateField(formData[field as keyof typeof formData], rules, formData as unknown as Record<string, unknown>);
    setFieldErrors((prev) => ({ ...prev, [field]: message ?? "" }));
  }

  const [formData, setFormData] = useState({ ...EMPTY_FORM });

  // Homeroom modal
  const [homeroomTeacher, setHomeroomTeacher] = useState<Teacher | null>(null);
  const [homeroomClassId, setHomeroomClassId] = useState("");

  // Workload & Performance modal
  const [inspectTeacher, setInspectTeacher] = useState<Teacher | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [workloadData, setWorkloadData] = useState<any>(null);
  const [performanceData, setPerformanceData] = useState<any>(null);

  const degreeLevels = ["BACHELOR", "MASTER", "PHD", "DIPLOMA", "OTHER"];
  const genders = ["MALE", "FEMALE"];
  const availableSubjects = [
    "Mathematics",
    "Physics",
    "Chemistry",
    "Biology",
    "English",
    "Amharic",
    "History",
    "Geography",
    "Civics",
    "ICT",
    "Physical Education",
    "Arts",
  ];
  const availableGrades = [9, 10, 11, 12];

  const fetchData = useCallback(async () => {
    if (fetchDataRef.current.isFetching) return;
    fetchDataRef.current.isFetching = true;
    setLoading(true);
    try {
      const [teachersRes, deptsRes, classesRes] = await Promise.all([
        vpAcademicApi.get("/teachers"),
        vpAcademicApi.get("/students/academic-options"),
        vpAcademicApi.get("/classes"),
      ]);

      if (teachersRes.ok) {
        const teachersData = await teachersRes.json();
        setTeachers(teachersData.teachers || teachersData);
      }

      if (deptsRes.ok) {
        const deptsData = await deptsRes.json();
        setDepartments((deptsData.departments || []).map((department: Department) => department.name));
      }

      if (classesRes.ok) {
        const clsData = await classesRes.json();
        setClasses(Array.isArray(clsData) ? clsData : Array.isArray(clsData?.classes) ? clsData.classes : []);
      }
    } catch (error) {
      console.error("Failed to fetch teachers:", error);
      setStatusMessage({ type: "error", text: "Failed to load teachers list." });
    } finally {
      setLoading(false);
      fetchDataRef.current.isFetching = false;
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredTeachers = teachers.filter((teacher) => {
    if (!teacher.user.is_active) return false;

    const matchesSearch =
      searchQuery === "" ||
      teacher.user.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.employee_id.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesDepartment = departmentFilter === "" || teacher.department === departmentFilter;

    const matchesGrade = gradeFilter === "" || teacher.grade_levels.includes(parseInt(gradeFilter));

    return matchesSearch && matchesDepartment && matchesGrade;
  });

  function handleEdit(teacher: Teacher) {
    setEditingTeacher(teacher);
    setModalError("");
    setFieldErrors({});
    setFormData({
      first_name: teacher.user.first_name || "",
      middle_name: teacher.user.middle_name || "",
      last_name: teacher.user.last_name || "",
      email: teacher.user.email,
      phone_number: teacher.user.phone_number || "",
      department: teacher.department || "",
      degree_level: teacher.degree_level || "BACHELOR",
      gender: teacher.gender === "FEMALE" ? "FEMALE" : "MALE",
      age: teacher.age?.toString() || "",
      experience_years: teacher.experience_years?.toString() || "",
      grade_levels: teacher.grade_levels || [],
      subjects: teacher.subjects || [],
      employee_id: teacher.employee_id,
    });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setModalError("");

    // Validate with shared rules; employee_id is only required when editing.
    const errs: Record<string, string> = {};
    for (const [field, rules] of Object.entries(teacherValidators)) {
      if (field === "employee_id" && !editingTeacher) continue;
      if (field === "phone_number" && editingTeacher && formData.phone_number === (editingTeacher.user.phone_number || "")) continue;
      const msg = validateField(formData[field as keyof typeof formData], rules, formData as unknown as Record<string, unknown>);
      if (msg) errs[field] = msg;
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setModalError(Object.values(errs)[0]);
      return;
    }

    const cleanEmail = formData.email.trim().toLowerCase();
    const ageNum = formData.age ? Number(formData.age) : null;
    const expNum = formData.experience_years ? Number(formData.experience_years) : null;

    if (editingTeacher && !formData.employee_id.trim()) {
      setModalError("Employee ID is required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = editingTeacher
        ? {
            department: formData.department,
            degree_level: formData.degree_level,
            age: ageNum,
            experience_years: expNum,
            grade_levels: formData.grade_levels,
            subjects: formData.subjects,
          }
        : {
            ...formData,
            first_name: formData.first_name.trim(),
            middle_name: formData.middle_name.trim(),
            last_name: formData.last_name.trim(),
            email: cleanEmail,
            phone_number: normalizePhone(formData.phone_number.trim()) || formData.phone_number.trim() || null,
            age: ageNum,
            experience_years: expNum,
          };

      const res = editingTeacher
        ? await vpAcademicApi.put(`/teachers/${editingTeacher.teacher_id}`, payload)
        : await vpAcademicApi.post("/teachers/register", payload);

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(data.error || t.operationFailed);
        return;
      }

      setShowModal(false);
      setEditingTeacher(null);
      setFormData({ ...EMPTY_FORM });
      setFieldErrors({});
      setStatusMessage({
        type: "success",
        text: editingTeacher
          ? "Teacher details updated successfully."
          : `Teacher registered (${data.employee_id || "Employee ID generated"}). ${
              data.email_sent
                ? "Login credentials sent via email."
                : data.email_warning || "Account created with auto-generated password."
            }`,
      });
      await fetchData();
    } catch (error) {
      console.error("Failed to save teacher:", error);
      setModalError(t.operationFailed);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete(teacherId: number) {
    if (!confirm(t.confirmDeleteTeacher)) return;
    try {
      const res = await vpAcademicApi.delete(`/teachers/${teacherId}`);
      if (res.ok) {
        setStatusMessage({ type: "success", text: "Teacher deactivated successfully." });
        await fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusMessage({ type: "error", text: err.error || t.failedDeleteTeacher });
      }
    } catch (error) {
      console.error("Failed to delete teacher:", error);
      setStatusMessage({ type: "error", text: t.failedDeleteTeacher });
    }
  }

  async function handleAssignHomeroom(e: React.FormEvent) {
    e.preventDefault();
    if (!homeroomTeacher || !homeroomClassId) {
      setModalError("Please select a class for homeroom assignment.");
      return;
    }
    setIsSubmitting(true);
    setModalError("");
    try {
      const res = await vpAcademicApi.put(`/teachers/${homeroomTeacher.teacher_id}/homeroom`, {
        class_id: parseInt(homeroomClassId),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setModalError(err.error || "Failed to assign homeroom.");
        return;
      }
      setStatusMessage({
        type: "success",
        text: `${homeroomTeacher.user.full_name} assigned as homeroom teacher.`,
      });
      setHomeroomTeacher(null);
      setHomeroomClassId("");
      await fetchData();
    } catch (err) {
      console.error("Assign homeroom error:", err);
      setModalError("Failed to assign homeroom.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function openInspectModal(teacher: Teacher) {
    setInspectTeacher(teacher);
    setInspectLoading(true);
    setWorkloadData(null);
    setPerformanceData(null);
    try {
      const [wlRes, perfRes] = await Promise.all([
        vpAcademicApi.get(`/teachers/${teacher.teacher_id}/workload`),
        vpAcademicApi.get(`/teachers/${teacher.teacher_id}/performance`),
      ]);
      if (wlRes.ok) setWorkloadData(await wlRes.json());
      if (perfRes.ok) setPerformanceData(await perfRes.json());
    } catch (error) {
      console.error("Failed to inspect teacher:", error);
    } finally {
      setInspectLoading(false);
    }
  }

  function toggleGradeLevel(grade: number) {
    setFormData((prev) => ({
      ...prev,
      grade_levels: prev.grade_levels.includes(grade)
        ? prev.grade_levels.filter((g) => g !== grade)
        : [...prev.grade_levels, grade],
    }));
  }

  function toggleSubject(subject: string) {
    setFormData((prev) => ({
      ...prev,
      subjects: prev.subjects.includes(subject)
        ? prev.subjects.filter((s) => s !== subject)
        : [...prev.subjects, subject],
    }));
  }

  function clearFilters() {
    setSearchQuery("");
    setDepartmentFilter("");
    setGradeFilter("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.availableTeachers}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.viewManageActiveTeachers}</p>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            statusMessage.type === "success"
              ? "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-900/30 dark:text-teal-300"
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
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.totalTeachersCard}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{teachers.filter((t) => t.user.is_active).length}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center">
              <span className="text-xl">👨‍🏫</span>
            </div>
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.departmentsCard}</p>
              <p className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1">{departments.length}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center">
              <span className="text-xl">🏢</span>
            </div>
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.subjectsTaughtCard}</p>
              <p className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1">{availableSubjects.length}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center">
              <span className="text-xl">📚</span>
            </div>
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{t.gradeLevelsCard}</p>
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{availableGrades.length}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center">
              <span className="text-xl">🎓</span>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-wrap gap-3">
            <div className="flex-1 min-w-[200px]">
              <input
                type="text"
                placeholder={t.searchTeachers}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:bg-slate-800 dark:text-white"
            >
              <option value="">{t.allDepartments}</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:bg-slate-800 dark:text-white"
            >
              <option value="">{t.allGrades}</option>
              {availableGrades.map((grade) => (
                <option key={grade} value={grade}>
                  Grade {grade}
                </option>
              ))}
            </select>
            {(searchQuery || departmentFilter || gradeFilter) && (
              <button
                onClick={clearFilters}
                className="rounded-lg border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                {t.clear}
              </button>
            )}
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50">
                    <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.employeeId}</th>
                    <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.name}</th>
                    <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.email}</th>
                    <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.department}</th>
                    <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.degree}</th>
                    <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.subjects}</th>
                    <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.grades}</th>
                    <th className="px-5 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {filteredTeachers.map((teacher) => (
                    <tr key={teacher.teacher_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition">
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">{teacher.employee_id}</span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{teacher.user.full_name}</p>
                          {teacher.experience_years !== null && teacher.experience_years !== undefined && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">{teacher.experience_years} {t.yearsExp}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="text-sm text-slate-600 dark:text-slate-400">{teacher.user.email}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                          {teacher.department || t.unassigned}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-slate-600 dark:text-slate-400">{teacher.degree_level || "N/A"}</td>
                      <td className="px-5 py-3.5">
                        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-[180px] truncate">
                          {teacher.subjects.length > 0 ? teacher.subjects.slice(0, 3).join(", ") : "-"}
                          {teacher.subjects.length > 3 && "..."}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-slate-600 dark:text-slate-400">
                        {teacher.grade_levels.length > 0 ? teacher.grade_levels.map((g) => `Grade ${g}`).join(", ") : "N/A"}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openInspectModal(teacher)}
                            className="rounded-lg border border-slate-200 dark:border-slate-600 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                          >
                            Workload
                          </button>
                          <button
                            onClick={() => {
                              setHomeroomTeacher(teacher);
                              setModalError("");
                              const assigned = classes.find((c) => c.homeroom_teacher_id === teacher.teacher_id);
                              setHomeroomClassId(assigned ? String(assigned.class_id) : "");
                            }}
                            className="rounded-lg border border-teal-200 bg-white dark:bg-slate-800 dark:border-teal-800 px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-100"
                          >
                            Homeroom
                          </button>
                          <button
                            onClick={() => handleEdit(teacher)}
                            className="rounded-lg bg-teal-50 dark:bg-teal-900/30 px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition"
                          >
                            {t.edit}
                          </button>
                          <button
                            onClick={() => handleDelete(teacher.teacher_id)}
                            className="rounded-lg bg-rose-50 dark:bg-rose-900/30 px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition"
                          >
                            {t.delete}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredTeachers.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-sm text-slate-400 dark:text-slate-500">
                        {teachers.filter((t) => t.user.is_active).length === 0 ? t.noActiveTeachers : t.noTeachersMatchFilters}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Register / Edit Teacher Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {editingTeacher ? t.editTeacher : "Register New Teacher"}
                </h2>
                {!editingTeacher && (
                  <p className="mt-1 text-xs text-slate-500">
                    Employee ID and secure login credentials are generated automatically and emailed to the teacher.
                  </p>
                )}
              </div>
              <button
                onClick={() => {
                  setShowModal(false);
                  setEditingTeacher(null);
                  setModalError("");
                  setFieldErrors({});
                }}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                ✕
              </button>
            </div>

            {modalError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-slate-800 dark:text-rose-300">
                {modalError}
              </div>
            )}

            {editingTeacher && <PersonalInfoReadOnlyNotice className="mb-4" />}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <PersonNameFields
                  value={formData}
                  legacyFullName={editingTeacher?.user.full_name}
                  errors={fieldErrors}
                  disabled={Boolean(editingTeacher)}
                  onChange={(patch) => {
                    setFormData((prev) => ({ ...prev, ...patch }));
                    setFieldErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(patch).map((key) => [key, ""])) }));
                  }}
                  className="sm:col-span-2"
                />

                {editingTeacher ? (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.employeeIdLabel} *</label>
                    <input
                      type="text"
                      required
                      disabled
                      readOnly
                      value={formData.employee_id}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm opacity-60"
                    />
                    {fieldErrors.employee_id && <p className="mt-1 text-xs text-rose-600">{fieldErrors.employee_id}</p>}
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.employeeIdLabel}</label>
                    <input
                      type="text"
                      disabled
                      value="Auto-generated on save"
                      className="w-full rounded-lg border border-slate-200 bg-white dark:border-slate-600 px-3 py-2 text-sm text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.email} *</label>
                  <EmailAutocompleteInput
                    required
                    value={formData.email}
                    disabled={Boolean(editingTeacher)}
                    readOnly={Boolean(editingTeacher)}
                    onChange={(email) => setFormData({ ...formData, email })}
                    onBlur={() => handleFieldBlur("email")}
                    className={`w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-800 dark:text-white ${editingTeacher ? "opacity-60" : ""}`}
                  />
                  {fieldErrors.email && <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.phoneNumber}</label>
                  <EthiopianPhoneField id="vp-teacher-phone" label={t.phoneNumber} value={formData.phone_number} disabled={Boolean(editingTeacher)} onChange={(phone_number) => setFormData({ ...formData, phone_number })} error={Boolean(fieldErrors.phone_number)} />
                  {fieldErrors.phone_number && <p className="mt-1 text-xs text-rose-600">{fieldErrors.phone_number}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.department} *</label>
                  <select
                    required
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    onBlur={() => handleFieldBlur("department")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="">Select department</option>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.department && <p className="mt-1 text-xs text-rose-600">{fieldErrors.department}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.degree}</label>
                  <select
                    value={formData.degree_level}
                    onChange={(e) => setFormData({ ...formData, degree_level: e.target.value })}
                    onBlur={() => handleFieldBlur("degree_level")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-800 dark:text-white"
                  >
                    {degreeLevels.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.degree_level && <p className="mt-1 text-xs text-rose-600">{fieldErrors.degree_level}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.gender} *</label>
                  <select
                    value={formData.gender}
                    disabled={Boolean(editingTeacher)}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    onBlur={() => handleFieldBlur("gender")}
                    className={`w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-800 dark:text-white ${editingTeacher ? "opacity-60" : ""}`}
                  >
                    {genders.map((gender) => (
                      <option key={gender} value={gender}>
                        {gender}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.gender && <p className="mt-1 text-xs text-rose-600">{fieldErrors.gender}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.age} (&gt;20)</label>
                  <input
                    type="number"
                    min="21"
                    max="100"
                    value={formData.age}
                    onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                    onBlur={() => handleFieldBlur("age")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-800 dark:text-white"
                  />
                  {fieldErrors.age && <p className="mt-1 text-xs text-rose-600">{fieldErrors.age}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.experienceYears}</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.experience_years}
                    onChange={(e) => setFormData({ ...formData, experience_years: e.target.value })}
                    onBlur={() => handleFieldBlur("experience_years")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-800 dark:text-white"
                  />
                  {fieldErrors.experience_years && <p className="mt-1 text-xs text-rose-600">{fieldErrors.experience_years}</p>}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t.selectGrades}</label>
                <div className="flex flex-wrap gap-2">
                  {availableGrades.map((grade) => (
                    <button
                      key={grade}
                      type="button"
                      onClick={() => toggleGradeLevel(grade)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                        formData.grade_levels.includes(grade)
                          ? "bg-teal-600 text-white"
                          : "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600"
                      }`}
                    >
                      Grade {grade}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t.selectSubjects}</label>
                <div className="flex flex-wrap gap-2">
                  {availableSubjects.map((subject) => (
                    <button
                      key={subject}
                      type="button"
                      onClick={() => toggleSubject(subject)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                        formData.subjects.includes(subject)
                          ? "bg-teal-600 text-white"
                          : "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600"
                      }`}
                    >
                      {subject}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingTeacher(null);
                    setFieldErrors({});
                  }}
                  className="w-full sm:w-auto rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition disabled:opacity-50"
                >
                  {isSubmitting ? t.loading : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Homeroom Assignment Modal */}
      {homeroomTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Assign Homeroom Class</h2>
              <button onClick={() => setHomeroomTeacher(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <p className="mb-4 text-sm text-slate-500">
              Teacher: <strong className="text-slate-800 dark:text-white">{homeroomTeacher.user.full_name}</strong>
            </p>
            {modalError && (
              <div className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{modalError}</div>
            )}
            <form onSubmit={handleAssignHomeroom} className="space-y-4">
              <select
                value={homeroomClassId}
                onChange={(e) => setHomeroomClassId(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              >
                <option value="">Select a class...</option>
                {classes.map((cls) => (
                  <option key={cls.class_id} value={cls.class_id}>
                    {cls.class_name}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setHomeroomTeacher(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  Assign Homeroom
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Teacher Workload & Performance Modal */}
      {inspectTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Workload & Performance: {inspectTeacher.user.full_name}
                </h2>
                <p className="text-xs text-slate-500">
                  {inspectTeacher.employee_id} · {inspectTeacher.department || "Unassigned"}
                </p>
              </div>
              <button onClick={() => setInspectTeacher(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            {inspectLoading ? (
              <div className="flex justify-center py-8">
                <div className="h-7 w-7 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <p className="text-xs text-slate-500">Weekly Periods</p>
                    <p className="text-xl font-bold text-slate-900 dark:text-white">
                      {workloadData?.weekly_periods ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <p className="text-xs text-slate-500">Assigned Classes</p>
                    <p className="text-xl font-bold text-teal-600">
                      {workloadData?.class_subjects?.length ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <p className="text-xs text-slate-500">Avg Student Score</p>
                    <p className="text-xl font-bold text-teal-600">
                      {performanceData?.average_student_grade !== undefined
                        ? `${Number(performanceData.average_student_grade).toFixed(1)}%`
                        : "N/A"}
                    </p>
                  </div>
                </div>

                {Array.isArray(workloadData?.class_subjects) && workloadData.class_subjects.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <div className="bg-slate-50 dark:bg-slate-700/50 px-4 py-2 text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                      Class & Subject Assignments
                    </div>
                    <ul className="divide-y divide-slate-100 dark:divide-slate-700 text-sm">
                      {workloadData.class_subjects.map((cs: any) => (
                        <li key={cs.class_subject_id} className="flex items-center justify-between px-4 py-2.5">
                          <span className="font-medium text-slate-900 dark:text-white">
                            {cs.subject?.subject_name || "Subject"}
                          </span>
                          <span className="text-xs text-slate-500">
                            {cs.school_class?.class_name || "Class"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setInspectTeacher(null)}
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
