"use client";

import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";

type Notification = { id: number; title: string; body: string; read: boolean; createdAt: string };

export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    const token = getToken("ADMIN");
    setLoading(true);
    const response = await fetch(`${API_BASE}/notifications`, { credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (response.ok) setNotifications((await response.json()).notifications || []);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function read(id?: number) {
    const token = getToken("ADMIN");
    const response = await fetch(`${API_BASE}/notifications${id ? `/${id}/read` : "/read-all"}`, { method: "PATCH", credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (response.ok) await load();
  }

  return (
    <section className="mx-auto max-w-5xl">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">Notifications</h1><button type="button" onClick={() => void read()} className="rounded-lg border px-3 py-2 text-sm">Mark all read</button></div>
      {loading ? <p className="mt-6">Loading...</p> : notifications.length === 0 ? <p className="mt-6 text-slate-500">No notifications.</p> : <div className="mt-6 space-y-3">{notifications.map((item) => <article key={item.id} className={`rounded-xl border p-4 dark:border-slate-700 ${item.read ? "" : "bg-teal-50 dark:bg-teal-950"}`}><p className="font-semibold">{item.title}</p><p className="mt-1 text-sm">{item.body}</p><div className="mt-3 flex items-center justify-between"><span className="text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</span>{!item.read && <button type="button" onClick={() => void read(item.id)} className="text-sm text-teal-700">Mark read</button>}</div></article>)}</div>}
    </section>
  );
}
