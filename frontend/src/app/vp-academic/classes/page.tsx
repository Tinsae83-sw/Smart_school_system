"use client";

import React, { useCallback, useEffect, useState } from "react";
import { vpAcademicApi } from "@/lib/api";

type ClassSubject = {
  class_subject_id: number;
  subject_id: number;
  subject_name: string;
  subject_code?: string;
  teacher_id: number;
  teacher_name?: string;
};

type SchoolClass = {
  class_id: number;
  class_name: string;
  academic_year: string;
  homeroom_teacher_id: number;
  homeroom_teacher_name?: string | null;
  student_count: number;
  capacity?: number;
  is_active?: boolean;
  grade_level?: number | null;
  stream?: string | null;
  assigned_subjects: ClassSubject[];
};

type Teacher = { teacher_id: number; user?: { full_name?: string }; full_name?: string };
type Subject = { subject_id: number; subject_name: string; subject_code?: string };
type RosterStudent = { student_id: number; full_name: string; student_number?: string | null; email?: string };

const inputCls =
  "w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500";

export default function ClassesPage() {
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [classModal, setClassModal] = useState<{ open: boolean; editing: SchoolClass | null }>({ open: false, editing: null });
  const [classForm, setClassForm] = useState({ class_name: "", grade_level: "", section: "", academic_year: "", homeroom_teacher_id: "", capacity: "40", is_active: true });
  const [rosterClass, setRosterClass] = useState<SchoolClass | null>(null);
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [offeringsClass, setOfferingsClass] = useState<SchoolClass | null>(null);
  const [offerForm, setOfferForm] = useState({ subject_id: "", teacher_id: "", credit_hour: "3" });
  const [busy, setBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, tRes, sRes] = await Promise.all([
        vpAcademicApi.get(`/../admin/classes?limit=100`),
        vpAcademicApi.get("/teachers"),
        vpAcademicApi.get(`/../admin/subjects?limit=200`),
      ]);
      if (cRes.ok) {
        const d = await cRes.json();
        setClasses(d.classes || d || []);
      }
      if (tRes.ok) {
        const d = await tRes.json();
        setTeachers(Array.isArray(d) ? d : d.teachers || []);
      }
      if (sRes.ok) {
        const d = await sRes.json();
        setSubjects(d.subjects || d || []);
      }
    } catch {
      setStatusMessage({ type: "error", text: "Failed to load classes." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  function openClassModal(cls: SchoolClass | null) {
    setClassForm({
      class_name: cls?.class_name || "",
      grade_level: cls?.grade_level ? String(cls.grade_level) : "",
      section: "",
      academic_year: cls?.academic_year || "",
      homeroom_teacher_id: cls?.homeroom_teacher_id ? String(cls.homeroom_teacher_id) : "",
      capacity: cls?.capacity ? String(cls.capacity) : "40",
      is_active: cls?.is_active !== false,
    });
    setClassModal({ open: true, editing: cls });
  }

  async function handleClassSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!classForm.academic_year.trim() || !classForm.homeroom_teacher_id) {
      setStatusMessage({ type: "error", text: "Academic year and homeroom teacher are required." });
      return;
    }
    setBusy(true);
    try {
      const payload = {
        class_name: classForm.class_name.trim() || undefined,
        grade_level: classForm.grade_level ? Number(classForm.grade_level) : undefined,
        section: classForm.section.trim() || undefined,
        academic_year: classForm.academic_year.trim(),
        homeroom_teacher_id: Number(classForm.homeroom_teacher_id),
        capacity: Number(classForm.capacity) || 40,
        is_active: classForm.is_active,
      };
      const res = classModal.editing
        ? await vpAcademicApi.put(`/../admin/classes/${classModal.editing.class_id}`, payload)
        : await vpAcademicApi.post(`/../admin/classes`, payload);
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", text: `Class ${classModal.editing ? "updated" : "created"}.` });
        setClassModal({ open: false, editing: null });
        await fetchAll();
      } else {
        setStatusMessage({ type: "error", text: body.error || "Failed to save class." });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteClass(cls: SchoolClass) {
    if (!confirm(`Delete class "${cls.class_name}"? This cannot be undone.`)) return;
    const res = await vpAcademicApi.delete(`/../admin/classes/${cls.class_id}`);
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setStatusMessage({ type: "success", text: "Class deleted." });
      await fetchAll();
    } else {
      setStatusMessage({ type: "error", text: body.error || "Failed to delete class." });
    }
  }

  async function handleToggleActive(cls: SchoolClass) {
    const res = await vpAcademicApi.put(`/../admin/classes/${cls.class_id}`, {
      class_name: cls.class_name,
      academic_year: cls.academic_year,
      homeroom_teacher_id: cls.homeroom_teacher_id,
      capacity: cls.capacity,
      is_active: cls.is_active === false,
    });
    if (res.ok) {
      setStatusMessage({ type: "success", text: `Class ${cls.is_active === false ? "activated" : "deactivated"}.` });
      await fetchAll();
    } else {
      const body = await res.json().catch(() => ({}));
      setStatusMessage({ type: "error", text: body.error || "Failed to update class." });
    }
  }

  async function openRoster(cls: SchoolClass) {
    setRosterClass(cls);
    setRoster([]);
    setRosterLoading(true);
    try {
      const res = await vpAcademicApi.get(`/../admin/classes/${cls.class_id}/roster`);
      if (res.ok) setRoster(await res.json());
    } finally {
      setRosterLoading(false);
    }
  }

  function openOfferings(cls: SchoolClass) {
    setOfferingsClass(cls);
    setOfferForm({ subject_id: "", teacher_id: "", credit_hour: "3" });
  }

  async function handleAddOffering(e: React.FormEvent) {
    e.preventDefault();
    if (!offeringsClass || !offerForm.subject_id || !offerForm.teacher_id) return;
    setBusy(true);
    try {
      const res = await vpAcademicApi.post(`/../admin/class-subject`, {
        class_id: offeringsClass.class_id,
        subject_id: Number(offerForm.subject_id),
        teacher_id: Number(offerForm.teacher_id),
        credit_hour: Number(offerForm.credit_hour) || 3,
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", text: "Subject offering added." });
        setOfferForm({ subject_id: "", teacher_id: "", credit_hour: "3" });
        await fetchAll();
        const refreshed = classes.find((c) => c.class_id === offeringsClass.class_id);
        if (refreshed) setOfferingsClass(refreshed);
      } else {
        setStatusMessage({ type: "error", text: body.error || "Failed to add offering." });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveOffering(classSubjectId: number) {
    if (!confirm("Remove this subject offering?")) return;
    const res = await vpAcademicApi.delete(`/../admin/class-subject/${classSubjectId}`);
    if (res.ok) {
      setStatusMessage({ type: "success", text: "Offering removed." });
      await fetchAll();
    } else {
      const body = await res.json().catch(() => ({}));
      setStatusMessage({ type: "error", text: body.error || "Failed to remove offering." });
    }
  }

  const offeringsSubjects = offeringsClass
    ? subjects.filter((s) => !(offeringsClass.assigned_subjects || []).some((cs) => cs.subject_id === s.subject_id))
    : subjects;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Classes & Rosters</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create and manage classes, view rosters, and configure subject offerings.
          </p>
        </div>
        <button onClick={() => openClassModal(null)} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition">
          New Class
        </button>
      </div>

      {statusMessage && (
        <div className={`rounded-xl border px-4 py-2.5 text-sm ${statusMessage.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
          {statusMessage.text}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700 overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading...</div>
        ) : classes.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No classes found. Create one to get started.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-700/50 dark:text-slate-400">
                  <th className="px-5 py-3">Class</th>
                  <th className="px-5 py-3">Year</th>
                  <th className="px-5 py-3">Homeroom Teacher</th>
                  <th className="px-5 py-3">Students</th>
                  <th className="px-5 py-3">Offerings</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {classes.map((cls) => (
                  <tr key={cls.class_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                    <td className="px-5 py-3 text-sm font-medium text-slate-900 dark:text-white">{cls.class_name}</td>
                    <td className="px-5 py-3 text-sm text-slate-600 dark:text-slate-300">{cls.academic_year}</td>
                    <td className="px-5 py-3 text-sm text-slate-600 dark:text-slate-300">{cls.homeroom_teacher_name || "—"}</td>
                    <td className="px-5 py-3 text-sm text-slate-600 dark:text-slate-300">
                      {cls.student_count}{cls.capacity ? ` / ${cls.capacity}` : ""}
                    </td>
                    <td className="px-5 py-3 text-sm text-slate-600 dark:text-slate-300">{cls.assigned_subjects?.length ?? 0}</td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cls.is_active === false ? "border-slate-200 bg-slate-100 text-slate-500" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>
                        {cls.is_active === false ? "INACTIVE" : "ACTIVE"}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button onClick={() => openRoster(cls)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300">Roster</button>
                        <button onClick={() => openOfferings(cls)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300">Subjects</button>
                        <button onClick={() => openClassModal(cls)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300">Edit</button>
                        <button onClick={() => handleToggleActive(cls)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300">
                          {cls.is_active === false ? "Activate" : "Deactivate"}
                        </button>
                        <button onClick={() => handleDeleteClass(cls)} className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Class modal */}
      {classModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleClassSubmit} className="w-full max-w-md rounded-2xl bg-white p-6 dark:bg-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{classModal.editing ? "Edit Class" : "New Class"}</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Class Name</label>
                <input className={inputCls} value={classForm.class_name} onChange={(e) => setClassForm({ ...classForm, class_name: e.target.value })} placeholder="e.g. Grade 10A" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Grade</label>
                  <input type="number" min={1} max={12} className={inputCls} value={classForm.grade_level} onChange={(e) => setClassForm({ ...classForm, grade_level: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Section</label>
                  <input className={inputCls} value={classForm.section} onChange={(e) => setClassForm({ ...classForm, section: e.target.value })} placeholder="A" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Capacity</label>
                  <input type="number" min={1} max={500} className={inputCls} value={classForm.capacity} onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Academic Year *</label>
                <input className={inputCls} value={classForm.academic_year} onChange={(e) => setClassForm({ ...classForm, academic_year: e.target.value })} placeholder="e.g. 2025/2026" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Homeroom Teacher *</label>
                <select className={inputCls} value={classForm.homeroom_teacher_id} onChange={(e) => setClassForm({ ...classForm, homeroom_teacher_id: e.target.value })}>
                  <option value="">Select teacher...</option>
                  {teachers.map((t) => (
                    <option key={t.teacher_id} value={t.teacher_id}>{t.user?.full_name || t.full_name || `Teacher #${t.teacher_id}`}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={classForm.is_active} onChange={(e) => setClassForm({ ...classForm, is_active: e.target.checked })} className="h-4 w-4 rounded border-slate-300 text-teal-600" />
                Active class
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setClassModal({ open: false, editing: null })} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-300">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Save</button>
            </div>
          </form>
        </div>
      )}

      {/* Roster modal */}
      {rosterClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 dark:bg-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{rosterClass.class_name} — Roster</h2>
            <div className="mt-4 max-h-80 overflow-y-auto">
              {rosterLoading ? (
                <p className="text-sm text-slate-500">Loading roster...</p>
              ) : roster.length === 0 ? (
                <p className="text-sm text-slate-400">No students enrolled in this class.</p>
              ) : (
                <table className="min-w-full">
                  <thead>
                    <tr className="text-left text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-700">
                      <th className="pb-2">#</th>
                      <th className="pb-2">Name</th>
                      <th className="pb-2">Student No.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {roster.map((s, i) => (
                      <tr key={s.student_id}>
                        <td className="py-2 text-sm text-slate-500">{i + 1}</td>
                        <td className="py-2 text-sm text-slate-900 dark:text-white">{s.full_name}</td>
                        <td className="py-2 text-sm text-slate-500">{s.student_number || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="mt-5 flex justify-end">
              <button onClick={() => setRosterClass(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-300">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Offerings modal */}
      {offeringsClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 dark:bg-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{offeringsClass.class_name} — Subject Offerings</h2>
            <div className="mt-4 max-h-56 overflow-y-auto">
              {(offeringsClass.assigned_subjects || []).length === 0 ? (
                <p className="text-sm text-slate-400">No subjects offered yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                  {offeringsClass.assigned_subjects.map((cs) => (
                    <li key={cs.class_subject_id} className="flex items-center justify-between py-2">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{cs.subject_name}</p>
                        <p className="text-xs text-slate-500">{cs.teacher_name || "Unassigned"}</p>
                      </div>
                      <button onClick={() => handleRemoveOffering(cs.class_subject_id)} className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50">Remove</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <form onSubmit={handleAddOffering} className="mt-4 space-y-3 border-t border-slate-200 dark:border-slate-700 pt-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Subject</label>
                  <select className={inputCls} value={offerForm.subject_id} onChange={(e) => setOfferForm({ ...offerForm, subject_id: e.target.value })}>
                    <option value="">Select...</option>
                    {offeringsSubjects.map((s) => (
                      <option key={s.subject_id} value={s.subject_id}>{s.subject_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Teacher</label>
                  <select className={inputCls} value={offerForm.teacher_id} onChange={(e) => setOfferForm({ ...offerForm, teacher_id: e.target.value })}>
                    <option value="">Select...</option>
                    {teachers.map((t) => (
                      <option key={t.teacher_id} value={t.teacher_id}>{t.user?.full_name || t.full_name || `#${t.teacher_id}`}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Credits</label>
                  <input type="number" min={1} max={10} className={inputCls} value={offerForm.credit_hour} onChange={(e) => setOfferForm({ ...offerForm, credit_hour: e.target.value })} />
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setOfferingsClass(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-300">Close</button>
                <button type="submit" disabled={busy || !offerForm.subject_id || !offerForm.teacher_id} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Add Offering</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
