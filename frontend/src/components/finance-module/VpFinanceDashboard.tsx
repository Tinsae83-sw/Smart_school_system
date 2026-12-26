"use client";

import { vpAdminApi } from "@/lib/api";
import { useFinanceModuleLang } from "./shared";
import { BudgetOverviewPanel } from "./BudgetOverviewPanel";
import { PurchaseRequestsManager } from "./PurchaseRequestsManager";
import { BudgetCheckPanel } from "./BudgetCheckPanel";
import { useState } from "react";

type Tab = "overview" | "requests" | "availability";

export function VpFinanceDashboard() {
  const { t } = useFinanceModuleLang();
  const [tab, setTab] = useState<Tab>("overview");

  const tabs: { key: Tab; label: string }[] = [
    { key: "overview", label: t.budgetOverview },
    { key: "requests", label: t.purchaseRequests },
    { key: "availability", label: t.checkAvailability },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.budgetOverview}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.purchaseRequests}</p>
      </div>

      <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            onClick={() => setTab(tb.key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === tb.key
                ? "bg-white text-orange-700 shadow-sm dark:bg-slate-700 dark:text-orange-200"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <BudgetOverviewPanel apiGet={(p) => vpAdminApi.get(p)} overviewPath="/finance/budget-overview" />
      )}
      {tab === "requests" && (
        <PurchaseRequestsManager
          apiGet={(p) => vpAdminApi.get(p)}
          apiPost={(p, d) => vpAdminApi.post(p, d)}
          basePath="/purchase-requests"
          showDepartment
        />
      )}
      {tab === "availability" && (
        <BudgetCheckPanel apiGet={(p) => vpAdminApi.get(p)} basePath="/finance/budget-availability" />
      )}
    </div>
  );
}
