"use client";

import { ReconciliationPanel } from "@/components/finance-module/ReconciliationPanel";
import { FinancePageHeader, useFinanceModuleLang } from "@/components/finance-module/shared";

export default function FinanceReconciliationPage() {
  const { t } = useFinanceModuleLang();
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <FinancePageHeader title={t.reconciliation} subtitle={t.auditLog} />
      <ReconciliationPanel />
    </div>
  );
}
