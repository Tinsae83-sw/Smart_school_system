"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ClipboardList, FileWarning, UserPlus, Users } from "lucide-react";
import { admissionsApi } from "@/lib/api";
import { cardClass } from "./components/shared";

type Stats = {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  incomplete: number;
};

const STATUS_LABELS: Record<string, string> = {
  PENDING_APPROVAL: "Pending Approval",
  INCOMPLETE: "Incomplete",
  ACTIVE: "Approved / Active",
  REJECTED: "Rejected",
};

export default function RegisteralDashboard() {
  const [stats, setStats] = useState<Stats>({ total: 0, pending: 0, approved: 0, rejected: 0, incomplete: 0 });
  const [recent, setRecent] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const fetchTotal = async (status?: string) => {
          const params = new URLSearchParams({ limit: "1" });
          if (status) params.set("status", status);
          const res = await admissionsApi.get(`/applications?${params.toString()}`);
          if (!res.ok) return 0;
          const payload = await res.json();
          return payload.pagination?.total ?? 0;
        };
        const [total, p, a, rj, i, recentRes] = await Promise.all([
          fetchTotal(), fetchTotal("PENDING_APPROVAL"), fetchTotal("ACTIVE"),
          fetchTotal("REJECTED"), fetchTotal("INCOMPLETE"),
          admissionsApi.get("/applications?limit=5"),
        ]);
        const recentPayload = recentRes.ok ? await recentRes.json() : null;
        if (!active) return;
        setStats({ total, pending: p, approved: a, rejected: rj, incomplete: i });
        setRecent(recentPayload?.data || []);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const cards = [
    { label: "Total Applications", value: stats.total, icon: <ClipboardList className="h-6 w-6" />, color: "text-navy-600 bg-navy-50 dark:bg-navy-900/30" },
    { label: "Pending Approval", value: stats.pending, icon: <FileWarning className="h-6 w-6" />, color: "text-amber-600 bg-amber-50 dark:bg-amber-900/30" },
    { label: "Approved", value: stats.approved, icon: <Users className="h-6 w-6" />, color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30" },
    { label: "Rejected", value: stats.rejected, icon: <FileWarning className="h-6 w-6" />, color: "text-rose-600 bg-rose-50 dark:bg-rose-900/30" },
  ];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Registrar Dashboard</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Student admission management overview.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        {cards.map(c => (
          <div key={c.label} className={`${cardClass} p-5`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">{c.label}</p>
                <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-white">{loading ? "…" : c.value}</p>
              </div>
              <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${c.color}`}>{c.icon}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className={`${cardClass} p-6 lg:col-span-2`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Recent Applications</h2>
            <Link href="/registeral/applications" className="text-sm font-semibold text-orange-600 hover:text-orange-700">View all</Link>
          </div>
          {recent.length === 0 ? (
            <p className="text-sm text-slate-500">No applications yet.</p>
          ) : (
            <div className="space-y-2">
              {recent.map((a: any) => (
                <Link
                  key={a.application_id}
                  href="/registeral/applications"
                  className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700/40"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{a.student?.full_name || a.application_number}</p>
                    <p className="text-xs text-slate-500 font-mono">{a.application_number} · {a.student?.class_name || ""}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {STATUS_LABELS[a.status] || a.status}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className={`${cardClass} p-6`}>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Quick Actions</h2>
          <div className="space-y-3">
            <Link href="/registeral/register" className="flex items-center gap-3 rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white hover:bg-orange-700">
              <UserPlus className="h-5 w-5" /> New Student Registration
            </Link>
            <Link href="/registeral/applications" className="flex items-center gap-3 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700">
              <ClipboardList className="h-5 w-5" /> Review Applications
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
