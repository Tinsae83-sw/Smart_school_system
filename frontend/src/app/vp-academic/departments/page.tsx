"use client";

import React, { useCallback, useEffect, useState } from "react";
import { vpAcademicApi } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";

type Faculty = {
  faculty_id: number;
  name: string;
  code?: string | null;
  description?: string | null;
  is_active: boolean;
  _count?: { departments: number };
};

type Department = {
  department_id: number;
  name: string;
  code?: string | null;
  description?: string | null;
  is_active: boolean;
  faculty_id?: number | null;
  faculty?: { faculty_id: number; name: string; code?: string | null } | null;
  head_of_department?: {
    dept_head_id: number;
    employee_id?: string;
    user?: { user_id: number; full_name: string; email?: string };
  } | null;
  _count?: { students: number };
  head_assignments?: Array<{
    assignment_id: number;
    status: string;
    start_date: string;
    end_date?: string | null;
    dept_head?: { user?: { full_name?: string } };
  }>;
};

type HeadCandidate = {
  user_id: number;
  full_name: string;
  email?: string;
  employee_id?: string | null;
  current_department?: string | null;
};

type Teacher = {
  teacher_id: number;
  user?: { full_name?: string };
  department?: string | null;
};

const inputCls =
  "w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500";

export default function DepartmentsPage() {
  const { language } = useLanguage();
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [candidates, setCandidates] = useState<HeadCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"departments" | "faculties">("departments");

  // modals
  const [facultyModal, setFacultyModal] = useState<{ open: boolean; editing: Faculty | null }>({ open: false, editing: null });
  const [deptModal, setDeptModal] = useState<{ open: boolean; editing: Department | null }>({ open: false, editing: null });
  const [headModalDept, setHeadModalDept] = useState<Department | null>(null);
  const [personnelDept, setPersonnelDept] = useState<Department | null>(null);
  const [historyDept, setHistoryDept] = useState<Department | null>(null);
  const [history, setHistory] = useState<Array<{
    assignment_id: number;
    status: string;
    start_date: string;
    end_date?: string | null;
    dept_head?: { user?: { full_name?: string } };
  }>>([]);
  const [personnelTeachers, setPersonnelTeachers] = useState<Teacher[]>([]);

  const [facultyForm, setFacultyForm] = useState({ name: "", code: "", description: "" });
  const [deptForm, setDeptForm] = useState({ name: "", code: "", description: "", faculty_id: "" });
  const [headUserId, setHeadUserId] = useState("");
  const [busy, setBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [fRes, dRes, cRes] = await Promise.all([
        vpAcademicApi.get("/faculties"),
        vpAcademicApi.get("/departments?include_inactive=true"),
        vpAcademicApi.get("/department-head-candidates"),
      ]);
      if (fRes.ok) setFaculties(await fRes.json());
      if (dRes.ok) setDepartments(await dRes.json());
      if (cRes.ok) setCandidates(await cRes.json());
    } catch {
      setStatusMessage({ type: "error", text: "Failed to load academic structure." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  async function openPersonnel(dept: Department) {
    setPersonnelDept(dept);
    setPersonnelTeachers([]);
    try {
      const res = await vpAcademicApi.get(`/departments/${dept.department_id}/personnel`);
      if (res.ok) {
        const data = await res.json();
        setPersonnelTeachers(data.teachers || []);
      }
    } catch {
      /* ignore */
    }
  }

  async function openHistory(dept: Department) {
    setHistoryDept(dept);
    setHistory([]);
    try {
      const res = await vpAcademicApi.get(`/departments/${dept.department_id}/head-history`);
      if (res.ok) setHistory(await res.json());
    } catch {
      /* ignore */
    }
  }

  function openFacultyModal(faculty: Faculty | null) {
    setFacultyForm({
      name: faculty?.name || "",
      code: faculty?.code || "",
      description: faculty?.description || "",
    });
    setFacultyModal({ open: true, editing: faculty });
  }

  function openDeptModal(dept: Department | null) {
    setDeptForm({
      name: dept?.name || "",
      code: dept?.code || "",
      description: dept?.description || "",
      faculty_id: dept?.faculty_id ? String(dept.faculty_id) : "",
    });
    setDeptModal({ open: true, editing: dept });
  }

  async function handleFacultySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (facultyForm.name.trim().length < 2) {
      setStatusMessage({ type: "error", text: "Faculty name is required." });
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: facultyForm.name.trim(),
        code: facultyForm.code.trim() || undefined,
        description: facultyForm.description.trim() || undefined,
      };
      const res = facultyModal.editing
        ? await vpAcademicApi.put(`/faculties/${facultyModal.editing.faculty_id}`, payload)
        : await vpAcademicApi.post("/faculties", payload);
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", text: `Faculty ${facultyModal.editing ? "updated" : "created"}.` });
        setFacultyModal({ open: false, editing: null });
        await fetchAll();
      } else {
        setStatusMessage({ type: "error", text: body.error || "Failed to save faculty." });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleFacultyDelete(faculty: Faculty) {
    if (!confirm(`Delete or deactivate faculty "${faculty.name}"?`)) return;
    const res = await vpAcademicApi.delete(`/faculties/${faculty.faculty_id}`);
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setStatusMessage({ type: "success", text: body.message || "Faculty removed." });
      await fetchAll();
    } else {
      setStatusMessage({ type: "error", text: body.error || "Failed to delete faculty." });
    }
  }

  async function handleFacultyToggle(faculty: Faculty) {
    const res = await vpAcademicApi.put(`/faculties/${faculty.faculty_id}`, { is_active: !faculty.is_active });
    if (res.ok) {
      setStatusMessage({ type: "success", text: `Faculty ${faculty.is_active ? "deactivated" : "activated"}.` });
      await fetchAll();
    } else {
      const body = await res.json().catch(() => ({}));
      setStatusMessage({ type: "error", text: body.error || "Failed to update faculty." });
    }
  }

  async function handleDeptSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (deptForm.name.trim().length < 2) {
      setStatusMessage({ type: "error", text: "Department name is required." });
      return;
    }
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        name: deptForm.name.trim(),
        code: deptForm.code.trim() || undefined,
        description: deptForm.description.trim() || undefined,
      };
      if (deptForm.faculty_id) payload.faculty_id = Number(deptForm.faculty_id);
      const res = deptModal.editing
        ? await vpAcademicApi.put(`/departments/${deptModal.editing.department_id}`, payload)
        : await vpAcademicApi.post("/departments", payload);
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", text: `Department ${deptModal.editing ? "updated" : "created"}.` });
        setDeptModal({ open: false, editing: null });
        await fetchAll();
      } else {
        setStatusMessage({ type: "error", text: body.error || "Failed to save department." });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeptToggle(dept: Department) {
    const res = await vpAcademicApi.put(`/departments/${dept.department_id}`, { is_active: !dept.is_active });
    if (res.ok) {
      setStatusMessage({ type: "success", text: `Department ${dept.is_active ? "deactivated" : "activated"}.` });
      await fetchAll();
    } else {
      const body = await res.json().catch(() => ({}));
      setStatusMessage({ type: "error", text: body.error || "Failed to update department." });
    }
  }

  async function handleDeptDelete(dept: Department) {
    if (!confirm(`Delete department "${dept.name}"?`)) return;
    const res = await vpAcademicApi.delete(`/departments/${dept.department_id}`);
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setStatusMessage({ type: "success", text: body.message || "Department deleted." });
      await fetchAll();
    } else {
      setStatusMessage({ type: "error", text: body.error || "Failed to delete department." });
    }
  }

  async function handleAssignHead() {
    if (!headModalDept || !headUserId) return;
    setBusy(true);
    try {
      const res = await vpAcademicApi.post(`/departments/${headModalDept.department_id}/head`, {
        user_id: Number(headUserId),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", text: "Department head assigned." });
        setHeadModalDept(null);
        setHeadUserId("");
        await fetchAll();
      } else {
        setStatusMessage({ type: "error", text: body.error || "Failed to assign department head." });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveHead(dept: Department) {
    if (!confirm(`Remove the head of "${dept.name}"?`)) return;
    const res = await vpAcademicApi.delete(`/departments/${dept.department_id}/head`);
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setStatusMessage({ type: "success", text: "Department head removed." });
      await fetchAll();
    } else {
      setStatusMessage({ type: "error", text: body.error || "Failed to remove department head." });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Academic Structure</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage faculties, departments and department head appointments.
          </p>
        </div>
        <button
          onClick={() => (activeTab === "departments" ? openDeptModal(null) : openFacultyModal(null))}
          className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
        >
          {activeTab === "departments" ? "New Department" : "New Faculty"}
        </button>
      </div>

      {statusMessage && (
        <div className={`rounded-xl border px-4 py-2.5 text-sm ${statusMessage.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
          {statusMessage.text}
        </div>
      )}

      <div className="inline-flex gap-1.5 rounded-xl bg-white dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
        {([
          ["departments", `Departments (${departments.length})`],
          ["faculties", `Faculties (${faculties.length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${activeTab === key ? "bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs" : "text-slate-600 dark:text-slate-400"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-10 text-center text-sm text-slate-500">Loading...</div>
      ) : activeTab === "departments" ? (
        <div className="rounded-xl border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-700/50 dark:text-slate-400">
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3">Faculty</th>
                  <th className="px-5 py-3">Head</th>
                  <th className="px-5 py-3">Students</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {departments.map((dept) => (
                  <tr key={dept.department_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                    <td className="px-5 py-3">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{dept.name}</p>
                      {dept.code ? <p className="text-xs text-slate-400">{dept.code}</p> : null}
                    </td>
                    <td className="px-5 py-3 text-sm text-slate-600 dark:text-slate-300">{dept.faculty?.name || "—"}</td>
                    <td className="px-5 py-3 text-sm text-slate-900 dark:text-white">
                      {dept.head_of_department?.user?.full_name || (language === "am" ? "ክፍት ነው" : "Vacant")}
                    </td>
                    <td className="px-5 py-3 text-sm text-slate-600 dark:text-slate-300">{dept._count?.students ?? 0}</td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${dept.is_active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-500"}`}>
                        {dept.is_active ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button onClick={() => openDeptModal(dept)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300">Edit</button>
                        <button onClick={() => setHeadModalDept(dept)} className="rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-700">
                          {dept.head_of_department ? "Replace Head" : "Assign Head"}
                        </button>
                        <button onClick={() => openPersonnel(dept)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300">Personnel</button>
                        <button onClick={() => openHistory(dept)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300">History</button>
                        {dept.head_of_department && (
                          <button onClick={() => handleRemoveHead(dept)} className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50">Remove</button>
                        )}
                        <button onClick={() => handleDeptToggle(dept)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300">
                          {dept.is_active ? "Deactivate" : "Activate"}
                        </button>
                        <button onClick={() => handleDeptDelete(dept)} className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {departments.length === 0 && (
                  <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">No departments found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {faculties.map((f) => (
            <div key={f.faculty_id} className="rounded-xl border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700 p-5">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white">{f.name}</h3>
                  {f.code ? <p className="text-xs text-slate-400">{f.code}</p> : null}
                </div>
                <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${f.is_active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-500"}`}>
                  {f.is_active ? "ACTIVE" : "INACTIVE"}
                </span>
              </div>
              {f.description ? <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{f.description}</p> : null}
              <p className="mt-2 text-xs text-slate-500">{f._count?.departments ?? 0} department(s)</p>
              <div className="mt-3 flex gap-2">
                <button onClick={() => openFacultyModal(f)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300">Edit</button>
                <button onClick={() => handleFacultyToggle(f)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300">
                  {f.is_active ? "Deactivate" : "Activate"}
                </button>
                <button onClick={() => handleFacultyDelete(f)} className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50">Delete</button>
              </div>
            </div>
          ))}
          {faculties.length === 0 && (
            <div className="col-span-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
              No faculties defined yet. Create one to group departments.
            </div>
          )}
        </div>
      )}

      {/* Faculty modal */}
      {facultyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleFacultySubmit} className="w-full max-w-md rounded-2xl bg-white p-6 dark:bg-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{facultyModal.editing ? "Edit Faculty" : "New Faculty"}</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Name *</label>
                <input className={inputCls} value={facultyForm.name} onChange={(e) => setFacultyForm({ ...facultyForm, name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Code</label>
                <input className={inputCls} value={facultyForm.code} onChange={(e) => setFacultyForm({ ...facultyForm, code: e.target.value })} placeholder="e.g. SCI" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea className={inputCls} rows={2} value={facultyForm.description} onChange={(e) => setFacultyForm({ ...facultyForm, description: e.target.value })} />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setFacultyModal({ open: false, editing: null })} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-300">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Save</button>
            </div>
          </form>
        </div>
      )}

      {/* Department modal */}
      {deptModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleDeptSubmit} className="w-full max-w-md rounded-2xl bg-white p-6 dark:bg-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{deptModal.editing ? "Edit Department" : "New Department"}</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Name *</label>
                <input className={inputCls} value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Code</label>
                  <input className={inputCls} value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Faculty</label>
                  <select className={inputCls} value={deptForm.faculty_id} onChange={(e) => setDeptForm({ ...deptForm, faculty_id: e.target.value })}>
                    <option value="">None</option>
                    {faculties.filter((f) => f.is_active || f.faculty_id === deptModal.editing?.faculty_id).map((f) => (
                      <option key={f.faculty_id} value={f.faculty_id}>{f.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea className={inputCls} rows={2} value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setDeptModal({ open: false, editing: null })} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-300">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Save</button>
            </div>
          </form>
        </div>
      )}

      {/* Assign head modal */}
      {headModalDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 dark:bg-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {headModalDept.head_of_department ? "Replace" : "Assign"} Head — {headModalDept.name}
            </h2>
            {headModalDept.head_of_department && (
              <p className="mt-1 text-xs text-slate-500">
                Current head: {headModalDept.head_of_department.user?.full_name}. Assigning a new head will end the current appointment.
              </p>
            )}
            <label className="mt-4 block text-xs font-semibold mb-1">Department Head *</label>
            <select className={inputCls} value={headUserId} onChange={(e) => setHeadUserId(e.target.value)}>
              <option value="">Select a department head...</option>
              {candidates.map((c) => (
                <option key={c.user_id} value={c.user_id}>
                  {c.full_name}{c.current_department ? ` (currently: ${c.current_department})` : ""}
                </option>
              ))}
            </select>
            {candidates.length === 0 && (
              <p className="mt-2 text-xs text-amber-600">No active DEPARTMENT_HEAD users found. Create the role account first.</p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button onClick={() => setHeadModalDept(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-300">Cancel</button>
              <button onClick={handleAssignHead} disabled={busy || !headUserId} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Assign</button>
            </div>
          </div>
        </div>
      )}

      {/* Personnel modal */}
      {personnelDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 dark:bg-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{personnelDept.name} — Personnel</h2>
            <div className="mt-4 max-h-80 overflow-y-auto">
              <p className="text-xs font-semibold text-slate-500 mb-1">HEAD</p>
              <p className="text-sm text-slate-900 dark:text-white mb-3">{personnelDept.head_of_department?.user?.full_name || "No head assigned"}</p>
              <p className="text-xs font-semibold text-slate-500 mb-1">TEACHERS ({personnelTeachers.length})</p>
              {personnelTeachers.length === 0 ? (
                <p className="text-sm text-slate-400">No teachers assigned to this department yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                  {personnelTeachers.map((t) => (
                    <li key={t.teacher_id} className="py-2 text-sm text-slate-800 dark:text-slate-200">{t.user?.full_name || `Teacher #${t.teacher_id}`}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="mt-5 flex justify-end">
              <button onClick={() => setPersonnelDept(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-300">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* History modal */}
      {historyDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 dark:bg-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{historyDept.name} — Head History</h2>
            <div className="mt-4 max-h-80 overflow-y-auto">
              {history.length === 0 ? (
                <p className="text-sm text-slate-400">No head assignment history.</p>
              ) : (
                <ul className="space-y-2">
                  {history.map((h) => (
                    <li key={h.assignment_id} className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-900 dark:text-white">{h.dept_head?.user?.full_name || "Unknown"}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${h.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{h.status}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {new Date(h.start_date).toLocaleDateString()} → {h.end_date ? new Date(h.end_date).toLocaleDateString() : "present"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="mt-5 flex justify-end">
              <button onClick={() => setHistoryDept(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-300">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
