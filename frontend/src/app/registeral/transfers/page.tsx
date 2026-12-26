"use client";

import { FormEvent, useEffect, useState } from "react";
import { admissionsApi, API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";
import { useRegistrarTranslation } from "@/translations/registrar";

type StudentRow = { student_id: number; name: string; student_number: string | null };
type Clearance = { student: { student_id: number; name: string; student_number: string | null; current_class: string | null }; blockers: { code: string; message: string; subjects?: string[] }[]; canTransfer: boolean };
type Transfer = { transfer_id: number; certificate_number: string; to_school: string | null; transfer_date: string; status: string; pdf_url: string | null };

export default function RegistrarTransfersPage() {
  const tr = useRegistrarTranslation();
  const [query, setQuery] = useState("");
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [studentId, setStudentId] = useState("");
  const [clearance, setClearance] = useState<Clearance | null>(null);
  const [toSchool, setToSchool] = useState("");
  const [reason, setReason] = useState("");
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0, 10));
  const [override, setOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [history, setHistory] = useState<Transfer[]>([]);

  async function search() {
    const response = await admissionsApi.get(`/students-by-class?q=${encodeURIComponent(query.trim())}`);
    if (!response.ok) return toast.error(tr("Failed to load students."));
    const body = await response.json();
    const rows: StudentRow[] = [];
    for (const classRow of body.data?.classes || []) {
      for (const student of classRow.students || []) rows.push({ student_id: student.student_id, name: student.name, student_number: student.student_number });
    }
    for (const student of body.data?.unassigned || []) rows.push({ student_id: student.student_id, name: student.name, student_number: student.student_number });
    setStudents(rows);
  }

  async function loadClearance(id: number) {
    setStudentId(String(id));
    const response = await admissionsApi.get(`/students/${id}/transfer-clearance`);
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(tr(body?.error || "Unable to check clearance."));
      return;
    }
    setClearance((await response.json()).data);
  }

  async function loadHistory() {
    const response = await admissionsApi.get("/transfers");
    if (response.ok) setHistory((await response.json()).data || []);
  }

  useEffect(() => { void loadHistory(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!studentId) return toast.error(tr("Select a student."));
    const response = await admissionsApi.post(`/students/${studentId}/transfers`, {
      to_school: toSchool,
      reason,
      transfer_date: transferDate,
      override_requested: override,
      override_reason: overrideReason,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(tr(body?.error || "Unable to transfer student."));
      return;
    }
    toast.success(tr("Student transfer completed."));
    setClearance(null);
    setToSchool("");
    setReason("");
    await loadHistory();
  }

  async function downloadCertificate(transferId: number) {
    const token = getToken("REGISTRAR") || getToken("PRINCIPAL");
    const response = await fetch(`${API_BASE}/admissions/transfers/${transferId}/certificate`, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      toast.error(tr("Unable to download transfer certificate."));
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `student-transfer-${transferId}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-2xl font-bold">{tr("Transfers")}</h1>
      <div className="grid gap-4 rounded-xl border p-4 md:grid-cols-[1fr_auto] dark:border-slate-700">
        <input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === "Enter" && void search()} placeholder={tr("Search student")} className="rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <button type="button" onClick={() => void search()} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">{tr("Search")}</button>
      </div>
      {students.length > 0 && (
        <div className="grid gap-2 md:grid-cols-2">
          {students.map((student) => (
            <button key={student.student_id} type="button" onClick={() => void loadClearance(student.student_id)} className={`rounded-xl border p-3 text-left dark:border-slate-700 ${studentId === String(student.student_id) ? "border-teal-600" : ""}`}>
              <span className="font-semibold">{student.name}</span>
              <span className="block text-xs text-slate-500">{student.student_number || tr("Not issued")}</span>
            </button>
          ))}
        </div>
      )}
      {clearance && (
        <form onSubmit={submit} className="space-y-4 rounded-xl border p-4 dark:border-slate-700">
          <div>
            <p className="font-semibold">{clearance.student.name} · {clearance.student.student_number || tr("Not issued")}</p>
            <p className="text-sm text-slate-500">{clearance.student.current_class || tr("Unassigned")}</p>
          </div>
          {clearance.blockers.length > 0 ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/30">
              {clearance.blockers.map((blocker) => <p key={blocker.code + blocker.message} className="text-sm text-rose-700 dark:text-rose-300">{blocker.message}</p>)}
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={override} onChange={(event) => setOverride(event.target.checked)} />
                {tr("Request Principal override")}
              </label>
              {override && <textarea value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} placeholder={tr("Principal override reason")} className="mt-2 min-h-20 w-full rounded-lg border px-3 py-2 dark:bg-slate-800" />}
            </div>
          ) : <p className="text-sm text-emerald-700">{tr("No clearance blockers.")}</p>}
          <input value={toSchool} onChange={(event) => setToSchool(event.target.value)} required placeholder={tr("Destination school")} className="w-full rounded-lg border px-3 py-2 dark:bg-slate-800" />
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} required placeholder={tr("Transfer reason")} className="min-h-20 w-full rounded-lg border px-3 py-2 dark:bg-slate-800" />
          <input type="date" value={transferDate} onChange={(event) => setTransferDate(event.target.value)} required className="rounded-lg border px-3 py-2 dark:bg-slate-800" />
          <button type="submit" className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white">{tr("Complete transfer")}</button>
        </form>
      )}
      <section>
        <h2 className="text-xl font-semibold">{tr("Transfer history")}</h2>
        <div className="mt-3 space-y-2">
          {history.map((item) => (
            <article key={item.transfer_id} className="flex items-center justify-between rounded-xl border p-3 dark:border-slate-700">
              <div><p className="font-semibold">{item.certificate_number}</p><p className="text-xs text-slate-500">{item.to_school || tr("Outside school")} · {item.status}</p></div>
              <button type="button" onClick={() => void downloadCertificate(item.transfer_id)} className="rounded-lg border px-3 py-2 text-sm">{tr("Download certificate")}</button>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
