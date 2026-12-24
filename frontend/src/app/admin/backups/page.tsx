"use client";

import { useEffect, useState } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";
import { useAdminTranslation } from "@/translations/admin";

type Backup = { id: string; kind: string; status: string; created_at: string; sha256: string; size: number };

export default function BackupsPage() {
  const tr = useAdminTranslation();
  const [status, setStatus] = useState<{ provisioned: boolean; reason?: string; backups: Backup[] } | null>(null);

  async function load() {
    const token = getToken("ADMIN");
    const response = await fetch(`${ADMIN_API_BASE}/backups/status`, { credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (response.ok) setStatus(await response.json());
  }

  useEffect(() => { void load(); }, []);

  async function createBackup() {
    const token = getToken("ADMIN");
    const response = await fetch(`${ADMIN_API_BASE}/backups`, { method: "POST", credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(body?.error || "Unable to create backup.");
      return;
    }
    toast.success("Backup created.");
    await load();
  }

  async function restoreBackup(backupId: string) {
    const confirmation = window.prompt(tr('backupRestorePrompt'));
    if (confirmation !== 'RESTORE') return;
    const password = window.prompt(tr('backupPasswordPrompt'));
    if (!password) return;
    const token = getToken('ADMIN');
    const response = await fetch(`${ADMIN_API_BASE}/backups/${encodeURIComponent(backupId)}/restore`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ password, confirmation }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(body?.error || 'Restore failed.');
      return;
    }
    toast.success('Restore completed.');
  }

  if (!status) return <p>{tr("backupLoading")}</p>;
  return (
    <section className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">{tr("backups")}</h1>
      {!status.provisioned ? (
        <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <p className="font-semibold">{tr("backupNotProvisioned")}</p>
          <p className="mt-1 text-sm">{status.reason || "pg_dump, pg_restore, and private persistent storage are not provisioned."}</p>
        </div>
      ) : (
        <button type="button" onClick={() => void createBackup()} className="mt-6 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">{tr("backupCreate")}</button>
      )}
      <div className="mt-6 space-y-3">
        {status.backups.map((backup) => (
          <article key={backup.id} className="rounded-xl border p-4 text-sm dark:border-slate-700">
            <p className="font-semibold">{backup.id}</p>
            <p>{backup.kind} · {backup.status} · {new Date(backup.created_at).toLocaleString()}</p>
            <p className="truncate text-xs text-slate-500">{backup.sha256}</p>
            {status.provisioned && <button type="button" onClick={() => void restoreBackup(backup.id)} className="mt-3 rounded-lg border border-rose-300 px-3 py-2 text-rose-700">{tr("backupRestore")}</button>}
          </article>
        ))}
        {status.backups.length === 0 && <p className="text-slate-500">{tr("backupNoBackups")}</p>}
      </div>
    </section>
  );
}
