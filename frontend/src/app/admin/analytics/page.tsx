"use client";

import { useEffect, useState } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";

type Analytics = { accountsByRole: { role: string; count: number }[]; accountsByStatus: { status: string; count: number }[]; loginActivity: { date: string; success: number; failed: number }[]; activeSessions: number; lockedAccounts: number };

export default function SystemAnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = getToken("ADMIN");
    fetch(`${ADMIN_API_BASE}/analytics`, { credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then(setData)
      .catch(() => setError("Unable to load analytics."));
  }, []);

  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Loading analytics...</p>;
  return (
    <section className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-bold">Analytics</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <article className="rounded-xl border p-4 dark:border-slate-700"><h2 className="font-semibold">Accounts by role</h2>{data.accountsByRole.map((row) => <p key={row.role} className="mt-2 text-sm">{row.role}: {row.count}</p>)}</article>
        <article className="rounded-xl border p-4 dark:border-slate-700"><h2 className="font-semibold">Accounts by status</h2>{data.accountsByStatus.map((row) => <p key={row.status} className="mt-2 text-sm">{row.status}: {row.count}</p>)}</article>
        <article className="rounded-xl border p-4 dark:border-slate-700"><h2 className="font-semibold">Sessions</h2><p className="mt-2 text-3xl font-bold">{data.activeSessions}</p><p className="text-sm text-slate-500">Active sessions</p></article>
        <article className="rounded-xl border p-4 dark:border-slate-700"><h2 className="font-semibold">Locked accounts</h2><p className="mt-2 text-3xl font-bold">{data.lockedAccounts}</p></article>
      </div>
      <article className="mt-6 rounded-xl border p-4 dark:border-slate-700"><h2 className="font-semibold">Logins and failures (30 days)</h2>{data.loginActivity.length ? data.loginActivity.map((row) => <p key={row.date} className="mt-2 text-sm">{row.date}: {row.success} success · {row.failed} failed</p>) : <p className="mt-2 text-sm text-slate-500">No login audit data.</p>}</article>
    </section>
  );
}
