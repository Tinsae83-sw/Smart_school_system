"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { admissionsApi } from "@/lib/api";
import { cardClass } from "../components/shared";
import { StudentIdCard, printIdCard, IdCardStudent } from "../components/StudentIdCard";
import { toast } from "@/components/Toast";
import { v, validateForm, type ValidationRules } from "@/lib/validation";
import { useLanguage } from "@/contexts/LanguageContext";
import { useRegistrarTranslation } from "@/translations/registrar";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";
import PersonNameFields from "@/components/PersonNameFields";

const EDIT_RULES: ValidationRules = {
  student_number: [v.required("Student number"), v.maxLength(30, "Student number")],
  first_name: [v.required("First name"), v.name("First name"), v.maxLength(50, "First name")],
  middle_name: [v.required("Middle name"), v.name("Middle name"), v.maxLength(50, "Middle name")],
  last_name: [v.required("Last name"), v.name("Last name"), v.maxLength(50, "Last name")],
  email: [v.email()],
  phone_number: [v.phone("Phone")],
  grade_level: [v.number({ label: "Grade level", min: 1, max: 20, integer: true })],
};

function editInputClass(errors: Record<string, string>, field: string) {
  const invalid = Boolean(errors[field]);
  return `mt-1 w-full rounded-xl border ${invalid ? "border-rose-400 dark:border-rose-500" : "border-slate-300 dark:border-slate-600"} bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:bg-slate-700 dark:text-white`;
}

function EditError({ message }: { message?: string }) {
  const tr = useRegistrarTranslation();
  if (!message) return null;
  return <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{tr(message)}</p>;
}

type ClassStudent = {
  student_id: number;
  student_number: string;
  name: string;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  email: string | null;
  phone_number: string | null;
  grade_level: number | null;
  gender: string | null;
};

type ClassDetail = {
  class_id: number;
  class_name: string;
  academic_year: string;
  grade_level: number | null;
  students: ClassStudent[];
};

function StudentsByClassContent() {
  const { language } = useLanguage();
  const tr = useRegistrarTranslation();
  const searchParams = useSearchParams();
  const classId = searchParams.get("class");
  const unassignedOnly = searchParams.get("unassigned") === "1";

  const [detail, setDetail] = useState<ClassDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<ClassStudent | null>(null);
  const [editForm, setEditForm] = useState({
    student_number: "",
    first_name: "",
    middle_name: "",
    last_name: "",
    email: "",
    phone_number: "",
    gender: "",
    grade_level: "",
  });
  const [saving, setSaving] = useState(false);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ClassStudent | null>(null);
  const [unenrollReason, setUnenrollReason] = useState("");
  const [idCardStudent, setIdCardStudent] = useState<ClassStudent | null>(null);
  const [directorySearch, setDirectorySearch] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      if (unassignedOnly) {
        const res = await admissionsApi.get(`/students-by-class?q=${encodeURIComponent(directorySearch)}`);
        if (!res.ok) throw new Error();
        const payload = await res.json();
        const unassigned = payload.data?.unassigned || [];
        setDetail({
          class_id: 0,
          class_name: tr("Unassigned"),
          academic_year: "",
          grade_level: null,
          students: unassigned,
        });
        return;
      }
      if (!classId) {
        setError("No class selected.");
        return;
      }
      const res = await admissionsApi.get(`/classes/${classId}/students`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || "Failed to load class students.");
        return;
      }
      const payload = await res.json();
      const nextDetail = payload.data || null;
      if (nextDetail && directorySearch.trim()) {
        const needle = directorySearch.trim().toLowerCase();
        nextDetail.students = nextDetail.students.filter((student: ClassStudent) =>
          student.name.toLowerCase().includes(needle) ||
          student.student_number.toLowerCase().includes(needle)
        );
      }
      setDetail(nextDetail);
    } catch {
      setError("Failed to load class students.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  function openEdit(s: ClassStudent) {
    setEditing(s);
    setEditErrors({});
    setEditForm({
      student_number: s.student_number,
      first_name: s.first_name || "",
      middle_name: s.middle_name || "",
      last_name: s.last_name || "",
      email: s.email || "",
      phone_number: s.phone_number || "",
      gender: s.gender || "",
      grade_level: s.grade_level != null ? String(s.grade_level) : "",
    });
  }

  function closeEdit() {
    setEditing(null);
    setEditErrors({});
  }

  async function saveEdit() {
    if (!editing) return;
    const rules = { ...EDIT_RULES };
    if (editForm.phone_number === (editing.phone_number || "")) delete rules.phone_number;
    const { isValid, errors } = validateForm(editForm, rules);
    setEditErrors(errors);
    if (!isValid) {
      toast.error(tr("Please correct the highlighted fields."));
      return;
    }
    setSaving(true);
    try {
      const res = await admissionsApi.put(`/students/${editing.student_id}`, {
        student_number: editForm.student_number,
        gender: editForm.gender || null,
        grade_level: editForm.grade_level === "" ? null : Number(editForm.grade_level),
        current_class_id: detail?.class_id || null,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(tr(body.error || "Failed to update student."));
        return;
      }
      setEditing(null);
      await load();
    } catch {
      toast.error(tr("Failed to update student."));
    } finally {
      setSaving(false);
    }
  }

  async function performDelete(s: ClassStudent) {
    if (unenrollReason.trim().length < 3) {
      toast.error(tr("A reason is required."));
      return;
    }
    setDeletingId(s.student_id);
    try {
      const res = await admissionsApi.delete(`/students/${s.student_id}`, {
        reason: unenrollReason.trim(),
        confirmation: "UNENROLL",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(tr(body.error || "Failed to delete student."));
        return;
      }
      if (editing?.student_id === s.student_id) setEditing(null);
      setPendingDelete(null);
      toast.success(tr(`${s.name} has been removed.`));
      await load();
    } catch {
      toast.error(tr("Failed to delete student."));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/registeral"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 transition dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
        >
          ← {tr("Back")}
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {detail ? `${detail.class_name} — ${tr("Students")}` : tr("Class Students")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {detail ? `${detail.academic_year} • ${detail.students.length} ${tr(detail.students.length === 1 ? "student" : "students")}` : tr("Select a class from the sidebar")}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <input
          value={directorySearch}
          onChange={(event) => setDirectorySearch(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && void load()}
          placeholder={tr("Search by name, student number, or guardian")}
          className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm dark:border-slate-600 dark:bg-slate-800"
        />
        <button type="button" onClick={() => void load()} className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white">
          {tr("Search")}
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-teal-600" />
        </div>
      ) : error ? (
        <div className={`${cardClass} p-6 text-center text-sm text-rose-600`}>{tr(error)}</div>
      ) : detail ? (
        <>
        {editing && (
          <div className={`${cardClass} p-6`}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tr("Edit Student")}</h2>
              <button onClick={closeEdit} className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                {tr("Cancel")}
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{tr("Student Number")}</label>
                <input
                  value={editForm.student_number}
                  onChange={(e) => setEditForm({ ...editForm, student_number: e.target.value })}
                  className={editInputClass(editErrors, "student_number")}
                />
                <EditError message={editErrors.student_number} />
              </div>
              <PersonNameFields
                value={editForm}
                legacyFullName={editing?.name}
                errors={editErrors}
                labels={{
                  first_name: tr("First name").replace(/ \*$/, ""),
                  middle_name: tr("Middle name").replace(/ \*$/, ""),
                  last_name: tr("Last name").replace(/ \*$/, ""),
                }}
                onChange={(patch) => setEditForm((prev) => ({ ...prev, ...patch }))}
              />
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{tr("Email")}</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className={editInputClass(editErrors, "email")}
                />
                <EditError message={editErrors.email} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{tr("Phone")}</label>
                <EthiopianPhoneField id="registrar-student-phone" label={tr("Phone")} value={editForm.phone_number} onChange={(phone_number) => setEditForm({ ...editForm, phone_number })} error={Boolean(editErrors.phone_number)} />
                <EditError message={editErrors.phone_number} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{tr("Gender")}</label>
                <select
                  value={editForm.gender}
                  onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                  className={editInputClass(editErrors, "gender")}
                >
                  <option value="">—</option>
                  <option value="Male">{tr("Male")}</option>
                  <option value="Female">{tr("Female")}</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{tr("Grade Level")}</label>
                <input
                  type="number"
                  value={editForm.grade_level}
                  onChange={(e) => setEditForm({ ...editForm, grade_level: e.target.value })}
                  className={editInputClass(editErrors, "grade_level")}
                />
                <EditError message={editErrors.grade_level} />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                onClick={saveEdit}
                disabled={saving}
                className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 transition disabled:opacity-50"
              >
                {tr(saving ? "Saving..." : "Save Changes")}
              </button>
            </div>
          </div>
        )}
        <div className={`${cardClass} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">{tr("Student Number")}</th>
                  <th className="px-4 py-3">{tr("Full Name")}</th>
                  <th className="px-4 py-3">{tr("Email")}</th>
                  <th className="px-4 py-3">{tr("Phone")}</th>
                  <th className="px-4 py-3">{tr("Gender")}</th>
                  <th className="px-4 py-3 text-right">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {detail.students.map((s, index) => (
                  <tr key={s.student_id} className="border-b border-slate-100 last:border-0 dark:border-slate-700/50">
                    <td className="px-4 py-3 text-slate-400">{index + 1}</td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{s.student_number}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{s.name}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{s.email || "—"}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{s.phone_number || "—"}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{tr(s.gender || "") || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openEdit(s)}
                          className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 transition dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600"
                        >
                          {tr("Edit")}
                        </button>
                        <button
                          onClick={() => setIdCardStudent(s)}
                          className="rounded-lg bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700 hover:bg-teal-100 transition dark:bg-teal-900/30 dark:text-teal-300"
                        >
                          {tr("ID Card")}
                        </button>
                        <button
                          onClick={() => setPendingDelete(s)}
                          disabled={deletingId === s.student_id}
                          className="rounded-lg bg-rose-50 px-3 py-1 text-xs font-medium text-rose-600 hover:bg-rose-100 transition disabled:opacity-50 dark:bg-rose-900/30 dark:text-rose-300"
                        >
                          {tr(deletingId === s.student_id ? "Deleting..." : "Delete")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {detail.students.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      {tr("No students enrolled in this class.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        </>
      ) : null}

      {idCardStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 backdrop-blur-sm"
          onClick={() => setIdCardStudent(null)}
        >
          <div
            className={`${cardClass} w-full max-w-lg p-6 shadow-xl`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tr("Student ID Card")}</h2>
              <button
                onClick={() => setIdCardStudent(null)}
                className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                {tr("Close")}
              </button>
            </div>
            <StudentIdCard
              student={idCardStudent as IdCardStudent}
              className={detail?.class_name}
              academicYear={detail?.academic_year}
            />
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => printIdCard(idCardStudent, detail?.class_name, detail?.academic_year, language)}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m10.5 0a48.536 48.536 0 00-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5zm-3 0h.008v.008H15V10.5z" />
                </svg>
                {tr("Print Card")}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 backdrop-blur-sm"
          onClick={() => !deletingId && setPendingDelete(null)}
        >
          <div
            className={`${cardClass} w-full max-w-md p-6 shadow-xl`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/40">
                <svg className="h-6 w-6 text-rose-600 dark:text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tr("Delete student?")}</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  <span className="font-semibold">{pendingDelete.name}</span>{" "}
                  <span className="font-mono text-xs text-slate-400">({pendingDelete.student_number})</span>
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-900/20 dark:text-rose-300">
              {tr("This will unenroll the student and keep all academic and financial history. The parent accounts will remain unchanged.")}
            </div>
            <label className="mt-4 block text-sm font-semibold text-slate-700 dark:text-slate-300">
              {tr("Unenrollment reason")}
              <textarea
                value={unenrollReason}
                onChange={(event) => setUnenrollReason(event.target.value)}
                className="mt-2 min-h-24 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
              />
            </label>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={!!deletingId}
                onClick={() => setPendingDelete(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {tr("Cancel")}
              </button>
              <button
                type="button"
                disabled={!!deletingId}
                onClick={() => performDelete(pendingDelete)}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
              >
                {deletingId === pendingDelete.student_id && (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                )}
                {tr(deletingId === pendingDelete.student_id ? "Unenrolling..." : "Confirm unenrollment")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudentsByClassPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-teal-600" />
        </div>
      }
    >
      <StudentsByClassContent />
    </Suspense>
  );
}
