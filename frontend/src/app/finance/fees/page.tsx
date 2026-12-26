"use client";

import { FeesPanel } from "@/components/finance-module/FeesPanel";
import { FinancePageHeader, useFinanceModuleLang } from "@/components/finance-module/shared";

export default function FinanceFeesPage() {
  const { t } = useFinanceModuleLang();
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <FinancePageHeader title={t.feeStructures} subtitle={t.invoices} />
      <FeesPanel />
    </div>
  );
}
