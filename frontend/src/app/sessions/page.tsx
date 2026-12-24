"use client";

import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";
import { toast } from "@/components/Toast";
import { getAuthenticatedRole, getToken } from "@/lib/auth";

type Session = { session_id: number; login_time: string; last_activity: string; ip_address?: string | null; user_agent?: string | null };

export default function OwnSessionsPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const role = getAuthenticatedRole();
      const token = role ? getToken(role) : null;
      const response = await fetch(`${API_BASE}/sessions/mine`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error();
      setSessions(await response.json());
    } catch {
      toast.error("Unable to load sessions.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function revoke(id?: number) {
    const role = getAuthenticatedRole();
    const token = role ? getToken(role) : null;
    const response = await fetch(`${API_BASE}/sessions/mine${id ? `/${id}` : ""}`, {
      method: "DELETE",
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) return toast.error("Unable to revoke session.");
    toast.success(id ? "Session revoked." : "Sessions revoked.");
    await load();
  }

  return (
    <main className="mx-auto min-h-screen max-w-4xl p-6">
      <h1 className="text-2xl font-bold">My sessions</h1>
      <button type="button" onClick={() => void revoke()} className="mt-4 rounded-lg bg-rose-700 px-4 py-2 text-sm text-white">Revoke all</button>
      {loading ? <p className="mt-6">Loading sessions...</p> : sessions.length === 0 ? <p className="mt-6 text-slate-500">No active sessions.</p> : (
        <div className="mt-6 space-y-3">
          {sessions.map((session) => (
            <article key={session.session_id} className="rounded-xl border p-4 dark:border-slate-700">
              <p className="text-sm">{session.ip_address || "IP unavailable"}</p>
              <p className="truncate text-xs text-slate-500">{session.user_agent || "User agent unavailable"}</p>
              <p className="mt-1 text-xs">Login {new Date(session.login_time).toLocaleString()} · Activity {new Date(session.last_activity).toLocaleString()}</p>
              <button type="button" onClick={() => void revoke(session.session_id)} className="mt-3 rounded-lg border px-3 py-2 text-sm">Revoke</button>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
