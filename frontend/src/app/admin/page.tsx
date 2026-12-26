"use client";

import { useCallback, useEffect, useState } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { useAdminTranslation, type AdminTranslationKey } from "@/translations/admin";
import { CHART_PALETTE, PortalBarChart, PortalDonutChart } from "@/components/charts/PortalCharts";

type AdminMetrics = {
  student_count: number;
  teacher_count: number;
  parent_count: number;
  admin_count: number;
  disabled_count: number;
  active_users: number;
  pending_students: number;
};

const metricFields: (keyof AdminMetrics)[] = [
  "student_count",
  "teacher_count",
  "parent_count",
  "admin_count",
  "disabled_count",
  "active_users",
  "pending_students",
];

function isAdminMetrics(value: unknown): value is AdminMetrics {
  return (
    typeof value === "object" &&
    value !== null &&
    metricFields.every((field) => Number.isSafeInteger(Reflect.get(value, field)))
  );
}

export default function AdminDashboardPage() {
  const tr = useAdminTranslation();
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState("");

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError("");
    setEmpty(false);
    try {
      const token = getToken("ADMIN");
      const response = await fetch(`${ADMIN_API_BASE}/dashboard`, {
        credentials: "include",
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(tr("adminLoadError"));
        return;
      }
      if (data && typeof data === "object" && !Array.isArray(data) && Object.keys(data).length === 0) {
        setEmpty(true);
        return;
      }
      if (!isAdminMetrics(data)) {
        setError(tr("adminLoadError"));
        return;
      }
      setMetrics(data);
    } catch {
      setError(tr("adminLoadError"));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const cards: { label: AdminTranslationKey; value: number }[] = metrics
    ? [
        { label: "adminStudentAccounts", value: metrics.student_count },
        { label: "adminTeacherAccounts", value: metrics.teacher_count },
        { label: "adminParentAccounts", value: metrics.parent_count },
        { label: "adminAdministratorAccounts", value: metrics.admin_count },
        { label: "adminActiveUsers", value: metrics.active_users },
        { label: "adminInactiveAccounts", value: metrics.disabled_count },
        { label: "adminInactiveStudents", value: metrics.pending_students },
      ]
    : [];

  return (
    <section className="mx-auto max-w-7xl">
      <div className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-300">{tr("adminOverview")}</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{tr("adminDashboardHeading")}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{tr("adminDashboardDescription")}</p>
      </div>

      {loading ? (
        <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {tr("adminLoading")}
        </div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <p>{error}</p>
          <button type="button" onClick={() => void loadMetrics()} className="mt-4 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800">
            {tr("adminRetry")}
          </button>
        </div>
      ) : empty || !metrics ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {tr("adminEmpty")}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(({ label, value }) => (
              <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <h2 className="text-sm font-medium text-slate-600 dark:text-slate-400">{tr(label)}</h2>
                <p className="mt-3 text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{value.toLocaleString()}</p>
              </article>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <PortalBarChart
              title={tr("adminOverview")}
              subtitle={tr("adminDashboardDescription")}
              data={[
                { name: tr("adminStudentAccounts"), count: metrics.student_count },
                { name: tr("adminTeacherAccounts"), count: metrics.teacher_count },
                { name: tr("adminParentAccounts"), count: metrics.parent_count },
                { name: tr("adminAdministratorAccounts"), count: metrics.admin_count },
              ]}
              xKey="name"
              series={[{ key: "count", label: tr("users"), color: CHART_PALETTE.teal }]}
            />
            <PortalDonutChart
              title={tr("adminActiveUsers")}
              subtitle={tr("adminInactiveAccounts")}
              data={[
                { name: tr("adminActiveUsers"), value: metrics.active_users, color: CHART_PALETTE.teal },
                { name: tr("adminInactiveAccounts"), value: metrics.disabled_count, color: CHART_PALETTE.navy },
                { name: tr("adminInactiveStudents"), value: metrics.pending_students, color: CHART_PALETTE.gold },
              ]}
              centerLabel={tr("users")}
            />
          </div>
        </div>
      )}
    </section>
  );
}
