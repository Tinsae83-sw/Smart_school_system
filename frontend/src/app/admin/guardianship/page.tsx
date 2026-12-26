"use client";

import { useCallback, useEffect, useState } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";
import { useAdminTranslation } from "@/translations/admin";

type Request = { request_id: number; parent_id: number; student_id: number; relationship: string; reason: string; status: string; requested_at: string };
type ParentResult = { parent_id: number; user: { full_name: string; email: string } };
type StudentResult = { student_id: number; student_number: string | null; user: { full_name: string; email: string } };
type GuardianLink = { student_parent_id: number; relationship: string; is_primary_contact: boolean; parent: { parent_id: number; user: { full_name: string; email: string } } };

export default function GuardianshipPage() {
  const tr = useAdminTranslation();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<{ parents: ParentResult[]; students: StudentResult[] } | null>(null);
  const [requests, setRequests] = useState<Request[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedParent, setSelectedParent] = useState<ParentResult | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentResult | null>(null);
  const [relationship, setRelationship] = useState("Guardian");
  const [isPrimary, setIsPrimary] = useState(false);
  const [links, setLinks] = useState<GuardianLink[]>([]);

  const headers = useCallback(() => {
    const token = getToken("ADMIN");
    return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  }, []);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`${ADMIN_API_BASE}/guardianship/requests`, { credentials: "include", headers: headers() });
      if (!response.ok) throw new Error();
      setRequests(await response.json());
    } catch {
      toast.error(tr("guardianshipError"));
    } finally {
      setLoading(false);
    }
  }, [headers, tr]);

  useEffect(() => { void loadRequests(); }, [loadRequests]);

  const loadLinks = useCallback(async (studentId: number) => {
    const response = await fetch(`${ADMIN_API_BASE}/guardianship/students/${studentId}/links`, { credentials: "include", headers: headers() });
    if (!response.ok) return toast.error(tr("guardianshipError"));
    setLinks(await response.json());
  }, [headers, tr]);

  useEffect(() => {
    if (selectedStudent) void loadLinks(selectedStudent.student_id);
  }, [selectedStudent, loadLinks]);

  async function runSearch() {
    if (query.trim().length < 2) return;
    const response = await fetch(`${ADMIN_API_BASE}/guardianship/search?q=${encodeURIComponent(query.trim())}`, { credentials: "include", headers: headers() });
    if (!response.ok) return toast.error(tr("guardianshipError"));
    setSearch(await response.json());
  }

  async function review(requestId: number, action: "approve" | "reject") {
    const reason = action === "reject" ? window.prompt("Rejection reason") || "" : "";
    const response = await fetch(`${ADMIN_API_BASE}/guardianship/requests/${requestId}/${action}`, {
      method: "POST",
      credentials: "include",
      headers: headers(),
      body: JSON.stringify({ reason }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(body?.error || tr("guardianshipError"));
      return;
    }
    toast.success(action === "approve" ? tr("guardianshipApprove") : tr("guardianshipReject"));
    await loadRequests();
  }

  async function saveLink() {
    if (!selectedParent || !selectedStudent) return toast.error(tr("guardianshipError"));
    const response = await fetch(`${ADMIN_API_BASE}/guardianship/links`, {
      method: "POST",
      credentials: "include",
      headers: headers(),
      body: JSON.stringify({ parent_id: selectedParent.parent_id, student_id: selectedStudent.student_id, relationship, is_primary_contact: isPrimary }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(body?.error || tr("guardianshipError"));
      return;
    }
    await loadLinks(selectedStudent.student_id);
  }

  async function unlink(linkId: number) {
    const response = await fetch(`${ADMIN_API_BASE}/guardianship/links/${linkId}`, { method: "DELETE", credentials: "include", headers: headers() });
    if (!response.ok) return toast.error(tr("guardianshipError"));
    if (selectedStudent) await loadLinks(selectedStudent.student_id);
  }

  return (
    <section className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-bold">{tr("guardianshipTitle")}</h1>
      <div className="mt-6 flex gap-2">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tr("guardianshipSearch")} className="min-w-0 flex-1 rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <button type="button" onClick={() => void runSearch()} className="rounded-lg bg-teal-700 px-4 py-2 text-white">{tr("guardianshipSearch")}</button>
      </div>
      {search && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border p-4 dark:border-slate-700"><h2 className="font-semibold">Parents</h2>{search.parents.map((parent) => <button type="button" key={parent.parent_id} onClick={() => setSelectedParent(parent)} className={`mt-2 block w-full rounded-lg border px-3 py-2 text-left text-sm ${selectedParent?.parent_id === parent.parent_id ? "border-teal-600" : ""}`}>{parent.user.full_name} · {parent.user.email}</button>)}</div>
          <div className="rounded-xl border p-4 dark:border-slate-700"><h2 className="font-semibold">Students</h2>{search.students.map((student) => <button type="button" key={student.student_id} onClick={() => setSelectedStudent(student)} className={`mt-2 block w-full rounded-lg border px-3 py-2 text-left text-sm ${selectedStudent?.student_id === student.student_id ? "border-teal-600" : ""}`}>{student.user.full_name} · {student.student_number || "Not issued"}</button>)}</div>
        </div>
      )}
      {selectedParent && selectedStudent && (
        <div className="mt-4 rounded-xl border p-4 dark:border-slate-700">
          <p className="text-sm">{selectedParent.user.full_name} → {selectedStudent.user.full_name}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <select value={relationship} onChange={(event) => setRelationship(event.target.value)} className="rounded-lg border px-3 py-2 dark:bg-slate-800"><option>Father</option><option>Mother</option><option>Guardian</option></select>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isPrimary} onChange={(event) => setIsPrimary(event.target.checked)} />{tr("guardianshipPrimary")}</label>
            <button type="button" onClick={() => void saveLink()} className="rounded-lg bg-teal-700 px-4 py-2 text-sm text-white">{tr("guardianshipLink")}</button>
          </div>
          {links.map((link) => (
            <div key={link.student_parent_id} className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
              <span>{link.parent.user.full_name} · {link.relationship}{link.is_primary_contact ? ` · ${tr("guardianshipPrimary")}` : ""}</span>
              <button type="button" onClick={() => void unlink(link.student_parent_id)} className="rounded-lg border border-rose-300 px-3 py-1 text-rose-700">{tr("guardianshipUnlink")}</button>
            </div>
          ))}
        </div>
      )}
      <h2 className="mt-8 text-xl font-semibold">{tr("guardianshipRequests")}</h2>
      {loading ? <p className="mt-4">{tr("guardianshipLoading")}</p> : requests.length === 0 ? <p className="mt-4 text-slate-500">{tr("guardianshipEmpty")}</p> : (
        <div className="mt-4 space-y-3">
          {requests.map((request) => (
            <article key={request.request_id} className="rounded-xl border p-4 dark:border-slate-700">
              <p className="font-semibold">{request.relationship} · Parent {request.parent_id} · Student {request.student_id}</p>
              <p className="mt-1 text-sm text-slate-500">{request.reason}</p>
              {request.status === "PENDING" && <div className="mt-3 flex gap-2"><button type="button" onClick={() => void review(request.request_id, "approve")} className="rounded-lg bg-teal-700 px-3 py-2 text-sm text-white">{tr("guardianshipApprove")}</button><button type="button" onClick={() => void review(request.request_id, "reject")} className="rounded-lg border border-rose-300 px-3 py-2 text-sm text-rose-700">{tr("guardianshipReject")}</button></div>}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
