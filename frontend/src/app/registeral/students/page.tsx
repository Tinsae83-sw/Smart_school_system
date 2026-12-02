"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { admissionsApi } from "@/lib/api";
import { cardClass } from "../components/shared";
import { toast } from "@/components/Toast";

type ClassStudent = {
  student_id: number;
  student_number: string;
  name: string;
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
  const searchParams = useSearchParams();
  const classId = searchParams.get("class");

  const [detail, setDetail] = useState<ClassDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<ClassStudent | null>(null);
  const [editForm, setEditForm] = useState({
    student_number: "",
    name: "",
    email: "",
    phone_number: "",
    gender: "",
    grade_level: "",
  });
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ClassStudent | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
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
      setDetail(payload.data || null);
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
    setEditForm({
      student_number: s.student_number,
      name: s.name,
      email: s.email || "",
      phone_number: s.phone_number || "",
      gender: s.gender || "",
      grade_level: s.grade_level != null ? String(s.grade_level) : "",
    });
  }

  function closeEdit() {
    setEditing(null);
  }

  async function saveEdit() {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await admissionsApi.put(`/students/${editing.student_id}`, {
        student_number: editForm.student_number,
        full_name: editForm.name,
        email: editForm.email || null,
        phone_number: editForm.phone_number || null,
        gender: editForm.gender || null,
        grade_level: editForm.grade_level === "" ? null : Number(editForm.grade_level),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || "Failed to update student.");
        return;
      }
      setEditing(null);
      await load();
    } catch {
      toast.error("Failed to update student.");
    } finally {
      setSaving(false);
    }
  }

  async function performDelete(s: ClassStudent) {
    setDeletingId(s.student_id);
    try {
      const res = await admissionsApi.delete(`/students/${s.student_id}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || "Failed to delete student.");
        return;
      }
      if (editing?.student_id === s.student_id) setEditing(null);
      setPendingDelete(null);
      toast.success(`${s.name} has been removed.`);
      await load();
    } catch {
      toast.error("Failed to delete student.");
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
          ← Back
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {detail ? `${detail.class_name} — Students` : "Class Students"}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {detail ? `${detail.academic_year} • ${detail.students.length} student${detail.students.length === 1 ? "" : "s"}` : "Select a class from the sidebar"}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-teal-600" />
        </div>
      ) : error ? (
        <div className={`${cardClass} p-6 text-center text-sm text-rose-600`}>{error}</div>
      ) : detail ? (
        <>
        {editing && (
          <div className={`${cardClass} p-6`}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Edit Student</h2>
              <button onClick={closeEdit} className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                Cancel
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Student Number</label>
                <input
                  value={editForm.student_number}
                  onChange={(e) => setEditForm({ ...editForm, student_number: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Full Name</label>
                <input
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Email</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Phone</label>
                <input
                  value={editForm.phone_number}
                  onChange={(e) => setEditForm({ ...editForm, phone_number: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Gender</label>
                <select
                  value={editForm.gender}
                  onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                >
                  <option value="">—</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Grade Level</label>
                <input
                  type="number"
                  value={editForm.grade_level}
                  onChange={(e) => setEditForm({ ...editForm, grade_level: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                onClick={saveEdit}
                disabled={saving}
                className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 transition disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Changes"}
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
                  <th className="px-4 py-3">Student Number</th>
                  <th className="px-4 py-3">Full Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Gender</th>
                  <th className="px-4 py-3 text-right">Actions</th>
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
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{s.gender || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openEdit(s)}
                          className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 transition dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => setPendingDelete(s)}
                          disabled={deletingId === s.student_id}
                          className="rounded-lg bg-rose-50 px-3 py-1 text-xs font-medium text-rose-600 hover:bg-rose-100 transition disabled:opacity-50 dark:bg-rose-900/30 dark:text-rose-300"
                        >
                          {deletingId === s.student_id ? "Deleting..." : "Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {detail.students.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      No students enrolled in this class.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        </>
      ) : null}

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
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Delete student?</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  <span className="font-semibold">{pendingDelete.name}</span>{" "}
                  <span className="font-mono text-xs text-slate-400">({pendingDelete.student_number})</span>
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-900/20 dark:text-rose-300">
              This will permanently remove the student record and their login account. This action cannot be undone.
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={!!deletingId}
                onClick={() => setPendingDelete(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Cancel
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
                {deletingId === pendingDelete.student_id ? "Deleting..." : "Delete permanently"}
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
