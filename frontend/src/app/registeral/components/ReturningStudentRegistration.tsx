"use client";

import { useState } from "react";
import { admissionsApi } from "@/lib/api";
import { toast } from "@/components/Toast";

type ReturningLookup = {
  student_id: number;
  student_number: string;
  full_name: string;
  grade_level: number;
  class_name: string;
  academic_year: string;
  stream?: string | null;
  guardians: Array<{ full_name: string; relationship?: string; is_primary_contact: boolean }>;
  documents: Array<{ document_id: number; document_type: string; file_name: string }>;
};

export default function ReturningStudentRegistration() {
  const [studentNumber, setStudentNumber] = useState("");
  const [student, setStudent] = useState<ReturningLookup | null>(null);
  const [requestType, setRequestType] = useState<"PROMOTION" | "REPEAT">("PROMOTION");
  const [targetStream, setTargetStream] = useState("");
  const [loading, setLoading] = useState(false);

  async function lookup() {
    setLoading(true);
    setStudent(null);
    try {
      const response = await admissionsApi.get(
        `/students/lookup?student_number=${encodeURIComponent(studentNumber.trim())}`,
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Student not found.");
      setStudent(body.data);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Unable to load student.");
    } finally {
      setLoading(false);
    }
  }

  async function submitRequest() {
    if (!student) return;
    setLoading(true);
    try {
      const response = await admissionsApi.post("/returning-requests", {
        student_id: student.student_id,
        request_type: requestType,
        target_stream: student.grade_level === 10 && requestType === "PROMOTION"
          ? targetStream
          : undefined,
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Unable to submit request.");
      toast.success("Returning-student request submitted for Principal approval.");
      setStudent(null);
      setStudentNumber("");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Unable to submit request.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Returning Student</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Load existing student information and submit a promotion or repeat request.
        </p>
        <div className="mt-4 flex gap-3">
          <input
            value={studentNumber}
            onChange={(event) => setStudentNumber(event.target.value)}
            placeholder="Student ID"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
          />
          <button type="button" disabled={loading || !studentNumber.trim()} onClick={lookup}
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            Load student
          </button>
        </div>
      </div>

      {student && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
          <div className="grid gap-4 md:grid-cols-2">
            <div><span className="text-xs text-slate-500">Student</span><p className="font-semibold">{student.full_name}</p></div>
            <div><span className="text-xs text-slate-500">Student ID</span><p className="font-semibold">{student.student_number}</p></div>
            <div><span className="text-xs text-slate-500">Current class</span><p className="font-semibold">{student.class_name} / Grade {student.grade_level}</p></div>
            <div><span className="text-xs text-slate-500">Academic year</span><p className="font-semibold">{student.academic_year}</p></div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold">
              Request
              <select value={requestType} onChange={(event) => setRequestType(event.target.value as "PROMOTION" | "REPEAT")}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900">
                <option value="PROMOTION">Promote to next grade</option>
                <option value="REPEAT">Repeat current grade</option>
              </select>
            </label>
            {student.grade_level === 10 && requestType === "PROMOTION" && (
              <label className="text-sm font-semibold">
                Grade 11 stream
                <select value={targetStream} onChange={(event) => setTargetStream(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900">
                  <option value="">Select stream</option>
                  <option value="NATURAL_SCIENCE">Natural Science</option>
                  <option value="SOCIAL_SCIENCE">Social Science</option>
                </select>
              </label>
            )}
          </div>

          <div className="mt-5">
            <p className="text-sm font-semibold">Guardians</p>
            <p className="mt-1 text-sm text-slate-500">
              {student.guardians.map((guardian) => guardian.full_name).join(", ") || "No linked guardians"}
            </p>
            <p className="mt-2 text-sm font-semibold">Stored documents: {student.documents.length}</p>
          </div>

          <button type="button" disabled={loading} onClick={submitRequest}
            className="mt-5 rounded-xl bg-navy-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            Submit to Principal
          </button>
        </div>
      )}
    </section>
  );
}
