"use client";

import Link from "next/link";
import React, { useEffect, useState } from "react";
import { ADMIN_API_BASE, DEPARTMENT_HEAD_API_BASE as API_BASE } from "@/lib/api";
import { v, validateForm, type ValidationRules } from "@/lib/validation";
import { toast } from "@/components/Toast";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";
import PersonNameFields from "@/components/PersonNameFields";

type Teacher = {
  teacher_id: number;
  full_name: string;
  email: string;
  phone_number?: string;
  department: string;
  subjects: string[];
  grade_levels: number[];
  degree_level?: string;
  experience_years?: number;
  hire_date?: string;
  workload: number;
  classes: { class_name: string; subject: string }[];
  status: string;
};

type SchoolClass = {
  class_id: number;
  class_name: string;
  academic_year: string;
};

type Subject = {
  subject_id: number;
  subject_name: string;
  subject_code: string;
};

export default function TeachersPage() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [department, setDepartment] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(null);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<number[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<number | null>(null);
  const [creditHour, setCreditHour] = useState("3");
  const [expandedTeacherId, setExpandedTeacherId] = useState<number | null>(null);
  const [assignErrors, setAssignErrors] = useState<Record<string, string>>({});
  const [taForm, setTaForm] = useState({
    first_name: "",
    middle_name: "",
    last_name: "",
    email: "",
    phone_number: "",
    password: "",
    subjects: "",
    grade_levels: "",
  });
  const [taErrors, setTaErrors] = useState<Record<string, string>>({});

  async function fetchTeachers() {
    setLoading(true);
    try {
      const token = localStorage.getItem("dept_head_token");
      const res = await fetch(`${API_BASE}/teachers`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setTeachers(data.teachers || []);
        setDepartment(data.department || "");
      }
    } catch (error) {
      console.error("Error fetching teachers:", error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchClasses() {
    try {
      const token = localStorage.getItem("dept_head_token");
      const res = await fetch(`${ADMIN_API_BASE}/classes`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setClasses(data.classes || data);
      }
    } catch (error) {
      console.error("Error fetching classes:", error);
    }
  }

  async function fetchSubjects() {
    try {
      const token = localStorage.getItem("dept_head_token");
      const res = await fetch(`${ADMIN_API_BASE}/subjects`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSubjects(data.subjects || []);
      }
    } catch (error) {
      console.error("Error fetching subjects:", error);
    }
  }

  useEffect(() => {
    fetchTeachers();
    fetchClasses();
    fetchSubjects();
  }, []);

  function handleTaInputChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    setTaForm(prev => ({ ...prev, [name]: value }));
    setTaErrors(prev => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  async function handleAddTaSubmit(e: React.FormEvent) {
    e.preventDefault();
    const rules: ValidationRules = {
      first_name: [v.required("First name"), v.name("First name"), v.maxLength(50, "First name")],
      middle_name: [v.required("Middle name"), v.name("Middle name"), v.maxLength(50, "Middle name")],
      last_name: [v.required("Last name"), v.name("Last name"), v.maxLength(50, "Last name")],
      email: [v.required("Email"), v.email("Email")],
      phone_number: [v.phone("Phone number")],
      password: [v.required("Password"), v.password("Password")],
    };
    const { isValid, errors } = validateForm(taForm, rules);
    if (!isValid) {
      setTaErrors(errors);
      return;
    }
    setTaErrors({});
    try {
      const token = localStorage.getItem("dept_head_token");
      const response = await fetch(`${API_BASE}/teachers/ta`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          first_name: taForm.first_name.trim(),
          middle_name: taForm.middle_name.trim(),
          last_name: taForm.last_name.trim(),
          email: taForm.email.trim().toLowerCase(),
          phone_number: taForm.phone_number || undefined,
          password: taForm.password,
          subjects: taForm.subjects.split(",").map(value => value.trim()).filter(Boolean),
          grade_levels: taForm.grade_levels.split(",").map(Number).filter(value => Number.isInteger(value) && value >= 1 && value <= 12),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setTaErrors({ form: data.error || "Failed to add teaching assistant." });
        return;
      }
      setShowAddModal(false);
      setTaForm({ first_name: "", middle_name: "", last_name: "", email: "", phone_number: "", password: "", subjects: "", grade_levels: "" });
      await fetchTeachers();
    } catch {
      setTaErrors({ form: "Failed to add teaching assistant. Please try again." });
    }
  }

  async function handleAssignCourse(e: React.FormEvent) {
    e.preventDefault();

    const rules: ValidationRules = {
      selectedClasses: [
        (value) => (Array.isArray(value) && value.length > 0 ? null : "Select at least one class."),
      ],
      selectedSubject: [v.required("Subject")],
      creditHour: [v.required("Credit hour"), v.number({ label: "Credit hour", min: 1, max: 10, integer: true })],
    };
    const { isValid, errors } = validateForm(
      { selectedClasses, selectedSubject, creditHour },
      rules
    );
    if (!isValid) {
      setAssignErrors(errors);
      return;
    }
    setAssignErrors({});
    if (!selectedTeacher) return;

    try {
      const token = localStorage.getItem("dept_head_token");

      let pendingCount = 0;
      for (const classId of selectedClasses) {
        const res = await fetch(`${API_BASE}/teachers/assign`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            teacher_id: selectedTeacher.teacher_id,
            class_id: classId,
            subject_id: selectedSubject,
            credit_hour: parseInt(creditHour)
          })
        });

        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.error || body.message || "Failed to submit assignment request");
        }
        if (body.status === "PENDING_APPROVAL") pendingCount += 1;
      }

      toast.success(
        pendingCount > 0
          ? `${pendingCount} assignment request(s) submitted — pending VP Academic approval.`
          : "Assignment request submitted."
      );
      setShowAssignModal(false);
      setSelectedTeacher(null);
      setSelectedClasses([]);
      setSelectedSubject(null);
      setCreditHour("3");
      setAssignErrors({});
      fetchTeachers();
    } catch (error) {
      console.error("Error assigning course:", error);
      toast.error(error instanceof Error ? error.message : "Failed to assign course. Please try again.");
    }
  }

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Department Teachers</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage teaching staff in <span className="font-medium text-teal-600">{department || "your department"}</span>
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
        >
          Add Teaching Assistant
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
        </div>
      ) : teachers.length === 0 ? (
        <div className="rounded-2xl bg-white p-12 text-center shadow-sm border border-slate-200">
          <p className="text-slate-500">No teachers found in your department.</p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Name</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Email</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Subjects</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Grade Levels</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Assigned Classes</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Workload</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Status</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map((teacher) => (
                  <tr key={teacher.teacher_id} className="hover:bg-slate-50 transition">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900">{teacher.full_name}</div>
                      <div className="text-xs text-slate-500">{teacher.degree_level}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">{teacher.email}</td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {teacher.subjects.map((subject, i) => (
                          <span key={i} className="inline-flex items-center rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700">
                            {subject}
                          </span>
                        ))}
                        {teacher.subjects.length === 0 && (
                          <span className="text-sm text-slate-400">No subjects</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {teacher.grade_levels.map((gl, i) => (
                        <span key={i}>{gl}{i < teacher.grade_levels.length - 1 ? ", " : ""}</span>
                      ))}
                    </td>
                    <td className="px-6 py-4">
                      {teacher.classes && teacher.classes.length > 0 ? (
                        <div>
                          <button
                            type="button"
                            aria-expanded={expandedTeacherId === teacher.teacher_id}
                            aria-controls={`assigned-classes-${teacher.teacher_id}`}
                            onClick={() => setExpandedTeacherId(
                              expandedTeacherId === teacher.teacher_id ? null : teacher.teacher_id
                            )}
                            className="inline-flex items-center gap-2 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-100 transition"
                          >
                            {teacher.classes.length} {teacher.classes.length === 1 ? "class" : "classes"}
                            <svg
                              className={`h-3.5 w-3.5 transition-transform ${expandedTeacherId === teacher.teacher_id ? "rotate-180" : ""}`}
                              viewBox="0 0 20 20"
                              fill="currentColor"
                              aria-hidden="true"
                            >
                              <path fillRule="evenodd" d="M5.22 7.47a.75.75 0 0 1 1.06 0L10 11.19l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 8.53a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                            </svg>
                          </button>
                          {expandedTeacherId === teacher.teacher_id && (
                            <div id={`assigned-classes-${teacher.teacher_id}`} className="mt-2 flex min-w-40 flex-col gap-1 rounded-lg border border-slate-200 bg-white p-2 shadow-sm">
                              {teacher.classes.map((cls, i) => (
                                <span key={i} className="rounded-md bg-teal-50 px-2 py-1 text-xs font-medium text-teal-700">
                                  {cls.class_name} - {cls.subject}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-sm text-slate-400">No classes assigned</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        teacher.workload <= 4 ? "bg-emerald-50 text-emerald-700" : 
                        teacher.workload <= 6 ? "bg-amber-50 text-amber-700" : 
                        "bg-rose-50 text-rose-700"
                      }`}>
                        {teacher.workload} classes
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        teacher.status === "Active" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${teacher.status === "Active" ? "bg-emerald-500" : "bg-rose-500"}`} />
                        {teacher.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => { setSelectedTeacher(teacher); setSelectedClasses([]); setSelectedSubject(null); setCreditHour("3"); setAssignErrors({}); setShowAssignModal(true); }}
                          className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 transition"
                        >
                          Assign Course
                        </button>
                        <Link
                          href={`/department-head/teachers/${teacher.teacher_id}/performance`}
                          className="rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-100 transition"
                        >
                          Performance
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Teaching Assistant Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Add Teaching Assistant</h2>
            <p className="mt-1 text-sm text-slate-500">Register a new teaching assistant for your department</p>
            <form onSubmit={handleAddTaSubmit} className="mt-6 space-y-4">
              <PersonNameFields
                value={taForm}
                errors={taErrors}
                onChange={(patch) => {
                  setTaForm((prev) => ({ ...prev, ...patch }));
                  setTaErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(patch).map((key) => [key, ""])) }));
                }}
              />
              {taErrors.form && <p className="text-sm text-red-600">{taErrors.form}</p>}
              <div>
                <label className="block text-sm font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  name="email"
                  value={taForm.email}
                  onChange={handleTaInputChange}
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${taErrors.email ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-teal-500 focus:ring-teal-500"}`}
                  placeholder="Enter email"
                />
                {taErrors.email && <p className="mt-1 text-xs text-red-600">{taErrors.email}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Phone Number</label>
                <EthiopianPhoneField id="dept-head-ta-phone" label="Phone Number" value={taForm.phone_number} onChange={(phone_number) => setTaForm((prev) => ({ ...prev, phone_number }))} error={Boolean(taErrors.phone_number)} />
                {taErrors.phone_number && <p className="mt-1 text-xs text-red-600">{taErrors.phone_number}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Password</label>
                <input
                  type="password"
                  name="password"
                  value={taForm.password}
                  onChange={handleTaInputChange}
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${taErrors.password ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-teal-500 focus:ring-teal-500"}`}
                  placeholder="Enter password"
                />
                {taErrors.password && <p className="mt-1 text-xs text-red-600">{taErrors.password}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Subjects (comma-separated)</label>
                <input
                  type="text"
                  name="subjects"
                  value={taForm.subjects}
                  onChange={handleTaInputChange}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="Math, Physics"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Grade Levels (comma-separated)</label>
                <input
                  type="text"
                  name="grade_levels"
                  value={taForm.grade_levels}
                  onChange={handleTaInputChange}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="9, 10, 11, 12"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
                >
                  Add TA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Course Modal */}
      {showAssignModal && selectedTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-slate-900">Assign Course to {selectedTeacher.full_name}</h2>
            <p className="mt-1 text-sm text-slate-500">Assign this teacher to classes and subject</p>
            <form onSubmit={handleAssignCourse} className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Select Classes</label>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-300 p-3 space-y-2">
                  {classes.length === 0 ? (
                    <p className="text-sm text-slate-500">No classes available</p>
                  ) : (
                    classes.map((cls) => (
                      <label key={cls.class_id} className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 p-1 rounded">
                        <input
                          type="checkbox"
                          checked={selectedClasses.includes(cls.class_id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedClasses([...selectedClasses, cls.class_id]);
                            } else {
                              setSelectedClasses(selectedClasses.filter(id => id !== cls.class_id));
                            }
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                        />
                        <span className="text-sm text-slate-700">
                          {cls.class_name} ({cls.academic_year})
                        </span>
                      </label>
                    ))
                  )}
                </div>
                {assignErrors.selectedClasses && <p className="mt-1 text-xs text-red-600">{assignErrors.selectedClasses}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Subject</label>
                <select
                  value={selectedSubject || ""}
                  onChange={(e) => setSelectedSubject(e.target.value ? Number(e.target.value) : null)}
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${assignErrors.selectedSubject ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-teal-500 focus:ring-teal-500"}`}
                >
                  <option value="">Select subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.subject_id} value={subject.subject_id}>
                      {subject.subject_name} ({subject.subject_code})
                    </option>
                  ))}
                </select>
                {assignErrors.selectedSubject && <p className="mt-1 text-xs text-red-600">{assignErrors.selectedSubject}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Credit Hours</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  step={1}
                  value={creditHour}
                  onChange={(e) => setCreditHour(e.target.value)}
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${assignErrors.creditHour ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-teal-500 focus:ring-teal-500"}`}
                />
                {assignErrors.creditHour && <p className="mt-1 text-xs text-red-600">{assignErrors.creditHour}</p>}
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowAssignModal(false);
                    setSelectedTeacher(null);
                    setSelectedClasses([]);
                    setSelectedSubject(null);
                    setCreditHour("3");
                    setAssignErrors({});
                  }}
                  className="flex-1 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
                >
                  Assign
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
