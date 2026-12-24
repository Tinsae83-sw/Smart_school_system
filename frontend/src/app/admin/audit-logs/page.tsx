"use client";

import { useCallback, useEffect, useState } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { useAdminTranslation } from "@/translations/admin";

type AuditLog = {
  log_id: number;
  action: string;
  timestamp: string;
  ip_address?: string | null;
  user_agent?: string | null;
  target_type?: string | null;
  target_id?: string | null;
  details?: unknown;
  user?: { user_id: number; full_name: string; email: string; role: string } | null;
};

export default function AuditLogsPage() {
  const tr = useAdminTranslation();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actor, setActor] = useState("");
  const [action, setAction] = useState("");
  const [target, setTarget] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const token = getToken("ADMIN");
    const params = new URLSearchParams({ page: String(page), limit: "25" });
    if (actor) params.set("actor", actor);
    if (action) params.set("action", action);
    if (target) params.set("target", target);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    try {
      const response = await fetch(`${ADMIN_API_BASE}/audit-logs?${params}`, { credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setLogs(data.logs || []);
      setPages(data.pagination?.pages || 1);
    } catch {
      setError(tr("auditLoadError"));
    } finally {
      setLoading(false);
    }
  }, [action, actor, dateFrom, dateTo, page, target, tr]);

  useEffect(() => { void load(); }, [load]);

  function submitFilters(event: React.FormEvent) {
    event.preventDefault();
    setPage(1);
    void load();
  }

  return (
    <section className="mx-auto max-w-7xl">
      <h1 className="text-2xl font-bold">{tr("auditLogs")}</h1>
      <form onSubmit={submitFilters} className="mt-6 grid gap-3 rounded-xl border p-4 md:grid-cols-5 dark:border-slate-700">
        <input value={actor} onChange={(event) => setActor(event.target.value)} placeholder={tr("auditActor")} className="rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <input value={action} onChange={(event) => setAction(event.target.value)} placeholder={tr("auditAction")} className="rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <input value={target} onChange={(event) => setTarget(event.target.value)} placeholder={tr("auditTarget")} className="rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} aria-label={tr("auditDateFrom")} className="rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} aria-label={tr("auditDateTo")} className="rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white md:col-span-5">Apply</button>
      </form>
      {loading ? <p className="mt-6">{tr("auditLoading")}</p> : error ? <p role="alert" className="mt-6 text-rose-700">{error}</p> : logs.length === 0 ? <p className="mt-6 text-slate-500">{tr("auditEmpty")}</p> : (
        <div className="mt-6 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead><tr className="text-left"><th className="p-3">Timestamp</th><th className="p-3">Actor</th><th className="p-3">Action</th><th className="p-3">Target</th><th className="p-3">IP</th><th className="p-3">User agent</th></tr></thead>
            <tbody>{logs.map((log) => (
              <tr key={log.log_id} className="border-t dark:border-slate-700">
                <td className="p-3">{new Date(log.timestamp).toLocaleString()}</td>
                <td className="p-3">{log.user?.full_name || `User ${log.user?.user_id ?? "-"}`}</td>
                <td className="p-3">{log.action}</td>
                <td className="p-3">{[log.target_type, log.target_id].filter(Boolean).join(":") || "-"}</td>
                <td className="p-3">{log.ip_address || "-"}</td>
                <td className="max-w-xs truncate p-3" title={log.user_agent || undefined}>{log.user_agent || "-"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <div className="mt-4 flex items-center justify-between">
        <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border px-3 py-2 disabled:opacity-50">Previous</button>
        <span className="text-sm">{page} / {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border px-3 py-2 disabled:opacity-50">Next</button>
      </div>
    </section>
  );
}
