"use client";

import Link from "next/link";
import React, { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { principalTranslations } from "@/translations/principal";
import { PRINCIPAL_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { AlertCircle, AlertTriangle, CalendarOff, ArrowLeftRight, Info, ShieldAlert, ShoppingCart } from "lucide-react";

async function fetchPrincipalData<T>(path: string): Promise<T> {
  const token = getToken("PRINCIPAL");
  const response = await fetch(`${PRINCIPAL_API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Principal API request failed (${response.status}): ${path}`);
  }
  return (await response.json()) as T;
}

type DashboardMetrics = {
  total_enrollment: number;
  staff_count: number;
  academic_year: string;
};

type ApprovalSummary = {
  counts: {
    purchase_requests: number;
    discipline: number;
    leave_requests: number;
    transfers: number;
  };
};

type ComplianceData = {
  overall_status: string;
  items: Record<string, { status: string; last_checked: string }>;
};

type RecentAlert = {
  type: string;
  message: string;
  priority: string;
  created_at: string;
};

function formatNumber(value: number | undefined) {
  if (value === undefined || value === null) return "0";
  return value.toLocaleString();
}

export default function PrincipalDashboardPage() {
  const { language } = useLanguage();
  const isAm = language === "am";
  const t = principalTranslations[language];

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [approvals, setApprovals] = useState<ApprovalSummary["counts"]>({
    purchase_requests: 0,
    discipline: 0,
    leave_requests: 0,
    transfers: 0,
  });
  const [compliance, setCompliance] = useState<ComplianceData | null>(null);
  const [alerts, setAlerts] = useState<RecentAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const labels = isAm
    ? {
        pendingApprovals: "በመጠባበቅ ላይ ያሉ ማጽደቂያዎች",
        pendingApprovalsSubtitle: "ትኩረትዎን የሚሹ ጥያቄዎች",
        purchases: "ግዢዎች",
        discipline: "ስነ-ስርዓት",
        leave: "ፈቃድ",
        transfers: "ዝውውሮች",
        pending: "በመጠባበቅ ላይ",
        noAlerts: "ምንም ማንቂያ የለም።",
        pendingActions: "ትኩረት የሚሹ የቅርብ ጊዜ ማንቂያዎች",
      }
    : {
        pendingApprovals: "Pending Approvals",
        pendingApprovalsSubtitle: "Items awaiting principal review",
        purchases: "Purchases",
        discipline: "Discipline",
        leave: "Leave",
        transfers: "Transfers",
        pending: "Pending",
        noAlerts: "No pending alerts.",
        pendingActions: "Recent items requiring attention",
      };

  useEffect(() => {
    let active = true;
    async function fetchAll() {
      setLoading(true);
      try {
        const results = await Promise.allSettled([
          fetchPrincipalData<DashboardMetrics>("/dashboard"),
          fetchPrincipalData<ApprovalSummary>("/notifications/summary"),
          fetchPrincipalData<ComplianceData>("/compliance"),
          fetchPrincipalData<RecentAlert[]>("/alerts"),
        ]);

        if (!active) return;
        if (results[0].status === "fulfilled") setMetrics(results[0].value);
        if (results[1].status === "fulfilled" && results[1].value?.counts) {
          setApprovals({
            purchase_requests: results[1].value.counts.purchase_requests || 0,
            discipline: results[1].value.counts.discipline || 0,
            leave_requests: results[1].value.counts.leave_requests || 0,
            transfers: results[1].value.counts.transfers || 0,
          });
        }
        if (results[2].status === "fulfilled") setCompliance(results[2].value);
        if (results[3].status === "fulfilled") setAlerts(results[3].value);

        const failures = results.filter((result) => result.status === "rejected");
        if (failures.length > 0) {
          setStatusMessage(t.unableToLoad);
        }
      } catch {
        if (active) setStatusMessage(t.unableToLoad);
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchAll();
    return () => {
      active = false;
    };
  }, [t.unableToLoad]);

  const getComplianceColor = (status: string) => {
    switch (status) {
      case "COMPLIANT":
        return "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300";
      case "WARNING":
        return "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300";
      case "NON_COMPLIANT":
        return "bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300";
      default:
        return "bg-slate-50 dark:bg-slate-900/30 text-slate-700 dark:text-slate-300";
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "HIGH":
        return "bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300";
      case "MEDIUM":
        return "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300";
      default:
        return "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300";
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-navy-200 border-t-teal-600" />
          <p className="text-slate-600 dark:text-slate-400">{t.loadingDashboard}</p>
        </div>
      </div>
    );
  }

  const approvalCards = [
    {
      key: "purchases",
      label: labels.purchases,
      count: approvals.purchase_requests,
      href: "/principal/financial",
      icon: ShoppingCart,
      tone: "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
    },
    {
      key: "discipline",
      label: labels.discipline,
      count: approvals.discipline,
      href: "/principal/grievances",
      icon: ShieldAlert,
      tone: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
    },
    {
      key: "leave",
      label: labels.leave,
      count: approvals.leave_requests,
      href: "/principal/grievances",
      icon: CalendarOff,
      tone: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    },
    {
      key: "transfers",
      label: labels.transfers,
      count: approvals.transfers,
      href: "/principal/grievances",
      icon: ArrowLeftRight,
      tone: "bg-navy-50 text-navy-700 dark:bg-navy-900/30 dark:text-navy-300",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.yekatitSchool}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.welcomeBack} · AY {metrics?.academic_year || "N/A"}
          </p>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
          {statusMessage}
        </div>
      )}

      {/* Enrolment and Staff Indicators */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{t.totalEnrollment}</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-900/30 dark:text-teal-400">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342" />
              </svg>
            </span>
          </div>
          <p className="text-3xl font-bold text-slate-900 dark:text-white">{formatNumber(metrics?.total_enrollment)}</p>
          <p className="mt-1 text-xs text-slate-400">{t.studentsRegistered}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{t.staffCount}</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
              </svg>
            </span>
          </div>
          <p className="text-3xl font-bold text-slate-900 dark:text-white">{formatNumber(metrics?.staff_count)}</p>
          <p className="mt-1 text-xs text-slate-400">{t.staffCount}</p>
        </div>
      </section>

      {/* Pending Approvals */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{labels.pendingApprovals}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{labels.pendingApprovalsSubtitle}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {approvalCards.map(({ key, label, count, href, icon: Icon, tone }) => (
            <Link
              key={key}
              href={href}
              className="rounded-xl border border-slate-200 p-4 transition hover:border-teal-300 hover:shadow-sm dark:border-slate-700 dark:hover:border-teal-700"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">{formatNumber(count)}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{labels.pending}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Compliance Status */}
      {compliance && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.complianceStatus}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.complianceSubtitle}</p>
            </div>
            <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${getComplianceColor(compliance.overall_status)}`}>
              {compliance.overall_status}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(compliance.items ?? {}).map(([key, item]) => (
              <div key={key} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium capitalize text-slate-700 dark:text-slate-300">
                    {key.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      item.status === "COMPLIANT"
                        ? "bg-teal-500"
                        : item.status === "WARNING"
                          ? "bg-amber-500"
                          : "bg-rose-500"
                    }`}
                  />
                </div>
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${getComplianceColor(item.status)}`}>
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Alerts */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.recentAlerts}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">{labels.pendingActions}</p>
          </div>
          <span className="inline-flex items-center rounded-full bg-rose-50 px-3 py-1 text-sm font-medium text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
            {alerts.length} {labels.pending}
          </span>
        </div>
        <div className="space-y-3">
          {alerts.slice(0, 5).map((alert, index) => (
            <div
              key={`${alert.type}-${index}`}
              className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    alert.priority === "HIGH"
                      ? "bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400"
                      : alert.priority === "MEDIUM"
                        ? "bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400"
                        : "bg-teal-100 text-teal-600 dark:bg-teal-900/40 dark:text-teal-400"
                  }`}
                >
                  {alert.priority === "HIGH" ? (
                    <AlertTriangle className="h-4 w-4" />
                  ) : alert.priority === "MEDIUM" ? (
                    <AlertCircle className="h-4 w-4" />
                  ) : (
                    <Info className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{alert.message}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${getPriorityColor(alert.priority)}`}>
                      {alert.priority}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{alert.type.replace(/_/g, " ")}</span>
                  </div>
                </div>
                <span className="shrink-0 text-xs text-slate-400 dark:text-slate-500">
                  {new Date(alert.created_at).toLocaleDateString(isAm ? "am-ET" : "en-US")}
                </span>
              </div>
            </div>
          ))}
          {alerts.length === 0 && (
            <p className="text-sm text-slate-400 dark:text-slate-500">{labels.noAlerts}</p>
          )}
        </div>
      </section>
    </div>
  );
}
