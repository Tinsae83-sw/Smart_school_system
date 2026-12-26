"use client";

import { useEffect, useState } from "react";
import { admissionsApi, API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";
import { useRegistrarTranslation } from "@/translations/registrar";

type Transcript = { transcript_id: number; serial_number?: string; generated_at: string; issued_at?: string; revoked_at?: string; pdf_url?: string; student: { student_id: number; student_number: string | null; user: { full_name: string } } };

export default function RegistrarTranscriptsPage() {
  const tr = useRegistrarTranslation();
  const [studentId, setStudentId] = useState("");
  const [transcripts, setTranscripts] = useState<Transcript[]>([]);

  async function load() {
    const suffix = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
    const response = await admissionsApi.get(`/transcripts${suffix}`);
    if (response.ok) setTranscripts((await response.json()).data || []);
  }

  useEffect(() => { void load(); }, []);

  async function issue() {
    if (!studentId) return toast.error(tr("Select or enter a student ID."));
    const response = await admissionsApi.post(`/students/${studentId}/transcripts`, {});
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(tr(body?.error || "Unable to issue transcript."));
      return;
    }
    toast.success(tr("Transcript issued."));
    await load();
  }

  async function revoke(transcriptId: number) {
    const reason = window.prompt(tr("Revocation reason"));
    if (!reason) return;
    const response = await admissionsApi.patch(`/transcripts/${transcriptId}/revoke`, { reason });
    if (response.ok) await load();
  }

  async function download(transcriptId: number) {
    const token = getToken("REGISTRAR");
    const response = await fetch(`${API_BASE}/admissions/transcripts/${transcriptId}/download`, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) return toast.error("Unable to download transcript.");
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "official-transcript.pdf";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">{tr("Official transcripts")}</h1>
      <div className="mt-6 flex gap-2">
        <input value={studentId} onChange={(event) => setStudentId(event.target.value)} placeholder={tr("Student ID")} className="flex-1 rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <button type="button" onClick={() => void issue()} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">{tr("Issue transcript")}</button>
      </div>
      <div className="mt-6 space-y-3">
        {transcripts.map((transcript) => (
          <article key={transcript.transcript_id} className="flex items-center justify-between rounded-xl border p-4 dark:border-slate-700">
            <div>
              <p className="font-semibold">{transcript.serial_number || "Unissued legacy transcript"}</p>
              <p className="text-sm text-slate-500">{transcript.student.user.full_name} · {transcript.student.student_number || tr("Not issued")}</p>
              {transcript.revoked_at && <p className="text-xs text-rose-600">{tr("Revoked")}</p>}
            </div>
            <div className="flex gap-2">
              {!transcript.revoked_at && <button type="button" onClick={() => void download(transcript.transcript_id)} className="rounded-lg border px-3 py-2 text-sm">{tr("Download")}</button>}
              {!transcript.revoked_at && <button type="button" onClick={() => void revoke(transcript.transcript_id)} className="rounded-lg border border-rose-300 px-3 py-2 text-sm text-rose-700">{tr("Revoke")}</button>}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
