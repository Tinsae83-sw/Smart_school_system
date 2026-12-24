"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";

type Announcement = { announcement_id: number; title: string; content: string; target_audience: string; status: string; created_at: string };
type Alert = { alert_id: number; title: string; message: string; target_audience: string; status: string; sent_at: string };
type Log = { log_id: number; communication_type: string; title: string; recipient_count: number; sent_at: string; status: string };

const AUDIENCES = ["ALL", "STUDENTS", "TEACHERS", "PARENTS", "STAFF", "NON_ACADEMIC_STAFF", "ADMIN", "PRINCIPAL", "VP_ACADEMIC", "VP_ADMINISTRATION", "DEPARTMENT_HEAD", "TEACHER", "STUDENT", "PARENT", "PTSA_REPRESENTATIVE", "SIC_MEMBER", "FINANCIAL_OFFICER", "REGISTRAR"];

export default function AdminCommunicationsPage() {
  const [history, setHistory] = useState<{ announcements: Announcement[]; alerts: Alert[]; logs: Log[] } | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [audience, setAudience] = useState("ALL");
  const [urgent, setUrgent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [alertAudience, setAlertAudience] = useState("ALL");

  const headers = useCallback(() => {
    const token = getToken("ADMIN");
    return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const response = await fetch(`${ADMIN_API_BASE}/communications/history`, { credentials: "include", headers: headers() });
    if (response.ok) setHistory(await response.json());
    else toast.error("Unable to load communications.");
    setLoading(false);
  }, [headers]);

  useEffect(() => { void load(); }, [load]);

  async function sendAnnouncement(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(`${ADMIN_API_BASE}/communications/announcements`, {
      method: "POST",
      credentials: "include",
      headers: headers(),
      body: JSON.stringify({ title, content, target_audience: audience, is_urgent: urgent, announcement_type: urgent ? "URGENT" : "GENERAL" }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(body?.error || "Unable to send announcement.");
      return;
    }
    toast.success("Announcement sent.");
    setTitle("");
    setContent("");
    await load();
  }

  async function archive(id: number) {
    const response = await fetch(`${ADMIN_API_BASE}/communications/announcements/${id}/archive`, { method: "PATCH", credentials: "include", headers: headers() });
    if (response.ok) { toast.success("Announcement archived."); await load(); }
  }

  async function sendAlert(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(`${ADMIN_API_BASE}/communications/alerts`, {
      method: "POST",
      credentials: "include",
      headers: headers(),
      body: JSON.stringify({
        alert_type: "GENERAL",
        title: alertTitle,
        message: alertMessage,
        severity: "HIGH",
        target_audience: alertAudience,
        delivery_method: "IN_APP",
      }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(body?.error || "Unable to send urgent alert.");
      return;
    }
    toast.success("Urgent alert sent.");
    setAlertTitle("");
    setAlertMessage("");
    await load();
  }

  async function cancel(id: number) {
    const response = await fetch(`${ADMIN_API_BASE}/communications/alerts/${id}/cancel`, { method: "PATCH", credentials: "include", headers: headers() });
    if (response.ok) { toast.success("Alert cancelled."); await load(); }
  }

  return (
    <section className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-bold">Communications</h1>
      <form onSubmit={sendAnnouncement} className="mt-6 grid gap-3 rounded-xl border p-4 dark:border-slate-700">
        <input value={title} onChange={(event) => setTitle(event.target.value)} required placeholder="Title" className="rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <textarea value={content} onChange={(event) => setContent(event.target.value)} required placeholder="Content" className="min-h-28 rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <select value={audience} onChange={(event) => setAudience(event.target.value)} className="rounded-lg border px-3 py-2 dark:bg-slate-800">{AUDIENCES.map((item) => <option key={item}>{item}</option>)}</select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={urgent} onChange={(event) => setUrgent(event.target.checked)} />Urgent announcement</label>
        <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">Send</button>
      </form>
      <form onSubmit={sendAlert} className="mt-4 grid gap-3 rounded-xl border border-rose-200 p-4 dark:border-rose-900">
        <h2 className="font-semibold">Urgent alert</h2>
        <input value={alertTitle} onChange={(event) => setAlertTitle(event.target.value)} required placeholder="Alert title" className="rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <textarea value={alertMessage} onChange={(event) => setAlertMessage(event.target.value)} required placeholder="Alert message" className="min-h-20 rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <select value={alertAudience} onChange={(event) => setAlertAudience(event.target.value)} className="rounded-lg border px-3 py-2 dark:bg-slate-800">{AUDIENCES.map((item) => <option key={item}>{item}</option>)}</select>
        <button type="submit" className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white">Send urgent alert</button>
      </form>
      {loading ? <p className="mt-6">Loading...</p> : history && (
        <div className="mt-8 space-y-8">
          <section><h2 className="text-xl font-semibold">Announcements</h2><div className="mt-3 space-y-2">{history.announcements.map((item) => <article key={item.announcement_id} className="flex items-center justify-between rounded-xl border p-3 dark:border-slate-700"><div><p className="font-semibold">{item.title}</p><p className="text-xs text-slate-500">{item.target_audience} · {item.status}</p></div>{item.status !== "ARCHIVED" && <button type="button" onClick={() => void archive(item.announcement_id)} className="rounded-lg border px-3 py-2 text-sm">Archive</button>}</article>)}</div></section>
          <section><h2 className="text-xl font-semibold">Urgent alerts</h2><div className="mt-3 space-y-2">{history.alerts.map((item) => <article key={item.alert_id} className="flex items-center justify-between rounded-xl border p-3 dark:border-slate-700"><div><p className="font-semibold">{item.title}</p><p className="text-xs text-slate-500">{item.target_audience} · {item.status}</p></div>{item.status !== "CANCELLED" && <button type="button" onClick={() => void cancel(item.alert_id)} className="rounded-lg border px-3 py-2 text-sm">Cancel</button>}</article>)}</div></section>
          <section><h2 className="text-xl font-semibold">Delivery history</h2><div className="mt-3 space-y-2">{history.logs.map((item) => <p key={item.log_id} className="rounded-xl border p-3 text-sm dark:border-slate-700">{item.communication_type}: {item.title} · {item.recipient_count} recipients · {item.status}</p>)}</div></section>
        </div>
      )}
    </section>
  );
}
