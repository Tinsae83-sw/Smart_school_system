"use client";

import { useState } from "react";
import { departmentHeadApi } from "@/lib/api";
import { useFinanceModuleLang } from "@/components/finance-module/shared";
import { DepartmentBudgetPanel } from "@/components/finance-module/DepartmentBudgetPanel";
import { DepartmentProposals } from "@/components/finance-module/DepartmentProposals";
import { PurchaseRequestsManager } from "@/components/finance-module/PurchaseRequestsManager";
import { BudgetCheckPanel } from "@/components/finance-module/BudgetCheckPanel";

type Tab = "budget" | "proposals" | "requests" | "availability";

export default function DepartmentFinancePage() {
  const { t } = useFinanceModuleLang();
  const [tab, setTab] = useState<Tab>("budget");

  const tabs: { key: Tab; label: string }[] = [
    { key: "budget", label: t.budgetOverview },
    { key: "proposals", label: t.budgetProposals },
    { key: "requests", label: t.purchaseRequests },
    { key: "availability", label: t.checkAvailability },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.budgetOverview}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.purchaseRequests} · {t.budgetProposals}</p>
      </div>

      <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            onClick={() => setTab(tb.key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === tb.key
                ? "bg-white text-teal-700 shadow-sm dark:bg-slate-700 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === "budget" && <DepartmentBudgetPanel />}
      {tab === "proposals" && <DepartmentProposals />}
      {tab === "requests" && (
        <PurchaseRequestsManager
          apiGet={(p) => departmentHeadApi.get(p)}
          apiPost={(p, d) => departmentHeadApi.post(p, d)}
          basePath="/finance/purchase-requests"
        />
      )}
      {tab === "availability" && (
        <BudgetCheckPanel
          apiGet={(p) => departmentHeadApi.get(p)}
          basePath="/finance/budget-availability"
          showDepartmentInput={false}
        />
      )}
    </div>
  );
}
