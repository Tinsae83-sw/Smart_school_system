"use client";

import { useCallback, useEffect, useState } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";
import { useAdminTranslation } from "@/translations/admin";

type Session = {
  session_id: number;
  user_id: number;
  login_time: string;
  last_activity: string;
  ip_address?: string | null;
  user_agent?: string | null;
  user?: { full_name: string; email: string; role: string };
};

export default function AdminSessionsPage() {
  const tr = useAdminTranslation();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const token = getToken("ADMIN");
    try {
      const response = await fetch(`${ADMIN_API_BASE}/sessions`, { credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!response.ok) throw new Error();
      setSessions(await response.json());
    } catch {
      toast.error(tr("sessionLoadError"));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => { void load(); }, [load]);

  async function revoke(id: number) {
    const token = getToken("ADMIN");
    const response = await fetch(`${ADMIN_API_BASE}/sessions/${id}`, { method: "DELETE", credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!response.ok) return toast.error(tr("sessionLoadError"));
    toast.success(tr("sessionRevoked"));
    await load();
  }

  async function revokeUser(userId: number) {
    const token = getToken("ADMIN");
    const response = await fetch(`${ADMIN_API_BASE}/users/${userId}/sessions`, { method: "DELETE", credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!response.ok) return toast.error(tr("sessionLoadError"));
    toast.success(tr("sessionsRevoked"));
    await load();
  }

  return (
    <section className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-bold">{tr("sessions")}</h1>
      {loading ? <p className="mt-6">{tr("sessionLoading")}</p> : sessions.length === 0 ? <p className="mt-6 text-slate-500">{tr("sessionEmpty")}</p> : (
        <div className="mt-6 space-y-3">
          {sessions.map((session) => (
            <article key={session.session_id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{session.user?.full_name || `User ${session.user_id}`}</p>
                  <p className="text-sm text-slate-500">{session.user?.email} · {session.ip_address || "IP unavailable"}</p>
                  <p className="mt-1 max-w-3xl truncate text-xs text-slate-500">{session.user_agent || "User agent unavailable"}</p>
                  <p className="mt-1 text-xs">Login {new Date(session.login_time).toLocaleString()} · Activity {new Date(session.last_activity).toLocaleString()}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => void revoke(session.session_id)} className="rounded-lg border px-3 py-2 text-sm">{tr("revokeSession")}</button>
                  <button type="button" onClick={() => void revokeUser(session.user_id)} className="rounded-lg bg-rose-700 px-3 py-2 text-sm text-white">{tr("revokeAllSessions")}</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
