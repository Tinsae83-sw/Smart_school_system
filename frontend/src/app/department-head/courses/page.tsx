"use client";

import React, { useEffect, useState } from "react";
import { ADMIN_API_BASE, DEPARTMENT_HEAD_API_BASE as API_BASE } from "@/lib/api";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type Subject = {
  subject_id: number;
  subject_name: string;
  subject_code: string;
  credit_hour: number;
};

type ClassSubject = {
  class_subject_id: number;
  school_class: {
    class_id: number;
    class_name: string;
    academic_year: string;
  };
  subject: {
    subject_id: number;
    subject_name: string;
    subject_code: string;
  };
  teacher: {
    teacher_id: number;
    user: {
      full_name: string;
    };
    department: string;
  };
  credit_hour?: number;
};

type SchoolClass = {
  class_id: number;
  class_name: string;
  academic_year: string;
};

type Teacher = {
  teacher_id: number;
  user: {
    full_name: string;
  };
  department?: string;
};

type AssignmentRequest = {
  request_id: number;
  status: string;
  academic_year: string;
  qualification_warning?: string | null;
  review_reason?: string | null;
  teacher?: { teacher_id: number; user?: { full_name?: string } };
  subject?: { subject_id: number; subject_name: string; subject_code?: string };
  school_class?: { class_id: number; class_name: string; academic_year?: string; grade_level?: number | null };
};

export default function CoursesPage() {
  const [classSubjects, setClassSubjects] = useState<ClassSubject[]>([]);
  const [assignmentRequests, setAssignmentRequests] = useState<AssignmentRequest[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [department, setDepartment] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    selectedClasses: [] as number[],
    subject_id: "",
    teacher_id: "",
    credit_hour: "3",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  async function fetchData() {
    setLoading(true);
    try {
      const token = localStorage.getItem("dept_head_token");
      
      const authHeaders = { Authorization: `Bearer ${token}` };
      const [classSubjectsRes, subjectsRes, classesRes, teachersRes, deptRes] = await Promise.all([
        fetch(`${ADMIN_API_BASE}/class-subject`, { headers: authHeaders }),
        fetch(`${ADMIN_API_BASE}/subjects`, { headers: authHeaders }),
        fetch(`${ADMIN_API_BASE}/classes`, { headers: authHeaders }),
        fetch(`${API_BASE}/teachers`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`${API_BASE}/teachers`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
      ]);

      if (classSubjectsRes.ok) {
        const data = await classSubjectsRes.json();
        const classSubjectsData = data.class_subjects || data;
        
        // Get department info first
        if (deptRes.ok) {
          const deptData = await deptRes.json();
          setDepartment(deptData.department || "");
          
          // Filter class subjects to only show those in this department
          const filteredClassSubjects = classSubjectsData.filter((cs: ClassSubject) => 
            cs.teacher?.department === deptData.department
          );
          setClassSubjects(filteredClassSubjects);
        }
      }
      
      if (subjectsRes.ok) {
        const data = await subjectsRes.json();
        setSubjects(data.subjects || data);
      }
      
      if (classesRes.ok) {
        const data = await classesRes.json();
        setClasses(data.classes || data);
      }
      
      if (teachersRes.ok) {
        const data = await teachersRes.json();
        setTeachers(data.teachers || []);
      }

      const requestsRes = await fetch(`${API_BASE}/course-assignments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (requestsRes.ok) {
        const data = await requestsRes.json();
        setAssignmentRequests(data.requests || []);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const rules: ValidationRules = {
      selectedClasses: [
        (value) => (Array.isArray(value) && value.length > 0 ? null : "Please select at least one class."),
      ],
      subject_id: [v.required("Subject")],
      teacher_id: [v.required("Teacher")],
      credit_hour: [v.required("Credit hour"), v.number({ label: "Credit hour", min: 1, max: 10, integer: true })],
    };
    const { isValid, errors } = validateForm(formData, rules);
    if (!isValid) {
      setFormErrors(errors);
      return;
    }
    setFormErrors({});

    let pendingCount = 0;
    try {
      const token = localStorage.getItem("dept_head_token");

      // Each assignment is submitted as a pending request for VP Academic approval (UC-106)
      for (const classId of formData.selectedClasses) {
        const res = await fetch(`${API_BASE}/teachers/assign`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            class_id: classId,
            subject_id: parseInt(formData.subject_id),
            teacher_id: parseInt(formData.teacher_id),
            credit_hour: parseInt(formData.credit_hour),
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(body.error || "Failed to submit course assignment request.");
          return;
        }
        if (body.status === "PENDING_APPROVAL") pendingCount += 1;
      }

      setShowModal(false);
      setFormErrors({});
      setFormData({ selectedClasses: [], subject_id: "", teacher_id: "", credit_hour: "3" });
      if (pendingCount > 0) {
        alert(`${pendingCount} assignment request(s) submitted for VP Academic approval.`);
      }
      fetchData();
    } catch (error) {
      console.error(error);
      alert("Failed to submit course assignment request.");
    }
  }

  async function handleDelete(classSubjectId: number) {
    if (!confirm("Are you sure you want to remove this course assignment?")) return;
    try {
      const token = localStorage.getItem("dept_head_token");
      const res = await fetch(`${ADMIN_API_BASE}/class-subject/${classSubjectId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to delete course");
      fetchData();
    } catch (error) {
      console.error(error);
      alert("Failed to delete course.");
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Department Courses</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage subject assignments in <span className="font-medium text-teal-600">{department || "your department"}</span>
          </p>
        </div>
        <button
          onClick={() => {
            setFormData({ selectedClasses: [], subject_id: "", teacher_id: "", credit_hour: "3" });
            setFormErrors({});
            setShowModal(true);
          }}
          className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
        >
          Assign Course
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
        </div>
      ) : (
        <div className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">Course Assignments</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-4">Class</th>
                  <th className="px-6 py-4">Subject</th>
                  <th className="px-6 py-4">Subject Code</th>
                  <th className="px-6 py-4">Teacher</th>
                  <th className="px-6 py-4">Academic Year</th>
                  <th className="px-6 py-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classSubjects.map((cs) => (
                  <tr key={cs.class_subject_id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 text-sm font-medium text-slate-900">{cs.school_class.class_name}</td>
                    <td className="px-6 py-4 text-sm text-slate-900">{cs.subject.subject_name}</td>
                    <td className="px-6 py-4 text-sm text-slate-500">{cs.subject.subject_code}</td>
                    <td className="px-6 py-4 text-sm text-slate-900">{cs.teacher?.user?.full_name || "Unassigned"}</td>
                    <td className="px-6 py-4 text-sm text-slate-500">{cs.school_class.academic_year}</td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => handleDelete(cs.class_subject_id)}
                        className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 transition"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
                {classSubjects.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                      No courses assigned in your department yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {assignmentRequests.length > 0 && (
        <div className="mt-6 rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">Assignment Requests</h2>
            <p className="mt-0.5 text-xs text-slate-500">Pending requests require VP Academic approval before taking effect.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3">Teacher</th>
                  <th className="px-6 py-3">Class</th>
                  <th className="px-6 py-3">Subject</th>
                  <th className="px-6 py-3">Year</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignmentRequests.map((r) => (
                  <tr key={r.request_id} className="hover:bg-slate-50">
                    <td className="px-6 py-3 text-sm font-medium text-slate-900">{r.teacher?.user?.full_name || "—"}</td>
                    <td className="px-6 py-3 text-sm text-slate-900">{r.school_class?.class_name || "—"}</td>
                    <td className="px-6 py-3 text-sm text-slate-900">{r.subject?.subject_name || "—"}</td>
                    <td className="px-6 py-3 text-sm text-slate-500">{r.academic_year}</td>
                    <td className="px-6 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        r.status === "APPROVED" ? "bg-emerald-50 text-emerald-700" :
                        r.status === "REJECTED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"
                      }`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-500 max-w-[220px]">
                      {r.status === "REJECTED" && r.review_reason ? `Reason: ${r.review_reason}` :
                       r.qualification_warning ? <span className="text-amber-600">{r.qualification_warning}</span> : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Assign Course Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Assign Course</h2>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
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
                          checked={formData.selectedClasses.includes(cls.class_id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFormData({ ...formData, selectedClasses: [...formData.selectedClasses, cls.class_id] });
                            } else {
                              setFormData({ ...formData, selectedClasses: formData.selectedClasses.filter(id => id !== cls.class_id) });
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
                {formErrors.selectedClasses && <p className="mt-1 text-xs text-red-600">{formErrors.selectedClasses}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Subject</label>
                <select
                  required
                  value={formData.subject_id}
                  onChange={(e) => setFormData({ ...formData, subject_id: e.target.value })}
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 ${formErrors.subject_id ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-slate-300 focus:border-teal-500 focus:ring-teal-500/20"}`}
                >
                  <option value="">Select Subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.subject_id} value={subject.subject_id}>
                      {subject.subject_name} ({subject.subject_code})
                    </option>
                  ))}
                </select>
                {formErrors.subject_id && <p className="mt-1 text-xs text-red-600">{formErrors.subject_id}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Teacher</label>
                <select
                  required
                  value={formData.teacher_id}
                  onChange={(e) => setFormData({ ...formData, teacher_id: e.target.value })}
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 ${formErrors.teacher_id ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-slate-300 focus:border-teal-500 focus:ring-teal-500/20"}`}
                >
                  <option value="">Select Teacher</option>
                  {teachers.map((teacher) => (
                    <option key={teacher.teacher_id} value={teacher.teacher_id}>
                      {teacher.user.full_name}
                    </option>
                  ))}
                </select>
                {formErrors.teacher_id && <p className="mt-1 text-xs text-red-600">{formErrors.teacher_id}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Credit Hour</label>
                <input
                  type="number"
                  required
                  min="1"
                  max="10"
                  value={formData.credit_hour}
                  onChange={(e) => setFormData({ ...formData, credit_hour: e.target.value })}
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 ${formErrors.credit_hour ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-slate-300 focus:border-teal-500 focus:ring-teal-500/20"}`}
                />
                {formErrors.credit_hour && <p className="mt-1 text-xs text-red-600">{formErrors.credit_hour}</p>}
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
                >
                  Assign Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
