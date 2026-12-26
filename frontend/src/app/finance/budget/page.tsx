"use client";

import { financeApi } from "@/lib/api";
import { BudgetCheckPanel } from "@/components/finance-module/BudgetCheckPanel";
import { BudgetOverviewPanel } from "@/components/finance-module/BudgetOverviewPanel";
import { FinancePageHeader, useFinanceModuleLang } from "@/components/finance-module/shared";

export default function FinanceBudgetPage() {
  const { t } = useFinanceModuleLang();
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <FinancePageHeader title={t.budgetOverview} subtitle={t.checkAvailability} />
      <BudgetOverviewPanel apiGet={(p) => financeApi.get(p)} overviewPath="/budget-overview" />
      <BudgetCheckPanel apiGet={(p) => financeApi.get(p)} basePath="/budget-availability" />
    </div>
  );
}
