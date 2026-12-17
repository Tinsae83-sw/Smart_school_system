"use client";

import { RefreshCw } from "lucide-react";
import type {
  Budget,
  Expenditure,
  FinanceTab,
  FinanceTransaction,
  IncomeTransaction,
  PurchaseRequest,
} from "./types";
import { FinanceBudgetTab } from "./FinanceBudgetTab";
import { FinanceExpendituresTab } from "./FinanceExpendituresTab";
import { FinanceIncomeTab } from "./FinanceIncomeTab";
import { FinanceRequestsTab } from "./FinanceRequestsTab";
import { FinanceReportTab } from "./FinanceReportTab";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  activeTab: FinanceTab;
  onSelectTab: (tab: FinanceTab) => void;
  loading: boolean;
  budgets: Budget[];
  expenditures: Expenditure[];
  income: IncomeTransaction[];
  purchaseRequests: PurchaseRequest[];
  allTransactions: FinanceTransaction[];
  totalIncome: number;
  totalExpenditures: number;
  netBalance: number;
  expendituresByCategory: { name: string; value: number }[];
  onAddExpenditure: () => void;
  onAddIncome: () => void;
  onNewRequest: () => void;
  onApprove: (requestId: number) => void;
  onReject: (requestId: number) => void;
};

export function FinanceTabs({
  activeTab,
  onSelectTab,
  loading,
  budgets,
  expenditures,
  income,
  purchaseRequests,
  allTransactions,
  totalIncome,
  totalExpenditures,
  netBalance,
  expendituresByCategory,
  onAddExpenditure,
  onAddIncome,
  onNewRequest,
  onApprove,
  onReject,
}: Props) {
  const { t } = useFinanceTranslations();

  const tabs: { id: FinanceTab; label: string; count?: number }[] = [
    { id: "budget", label: t.budgetOverview },
    { id: "expenditures", label: t.expenditures, count: expenditures.length },
    { id: "income", label: t.income, count: income.length },
    { id: "requests", label: t.purchaseRequests, count: purchaseRequests.length },
    { id: "report", label: t.report },
  ];

  return (
    <section
      id="finance-sections"
      className="scroll-mt-20 overflow-hidden rounded-3xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <nav
        role="tablist"
        aria-label="Finance sections"
        className="m-3 flex gap-1 overflow-x-auto rounded-2xl bg-slate-50 p-1.5 dark:bg-slate-800/60"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => onSelectTab(tab.id)}
            className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === tab.id
                ? "bg-white text-orange-800 shadow-sm dark:bg-slate-700 dark:text-orange-200"
                : "text-slate-500 hover:bg-white/60 hover:text-slate-800 dark:hover:bg-slate-700/60 dark:hover:text-slate-200"
            }`}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  activeTab === tab.id
                    ? "bg-orange-50 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300"
                    : "bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 p-8 text-slate-500">
          <RefreshCw className="h-6 w-6 animate-spin text-orange-700" aria-hidden="true" />
          <p className="text-sm">{t.loading}</p>
        </div>
      ) : (
        <>
          {activeTab === "budget" && <FinanceBudgetTab budgets={budgets} />}
          {activeTab === "expenditures" && <FinanceExpendituresTab expenditures={expenditures} onAddExpenditure={onAddExpenditure} />}
          {activeTab === "income" && <FinanceIncomeTab income={income} onAddIncome={onAddIncome} />}
          {activeTab === "requests" && (
            <FinanceRequestsTab
              purchaseRequests={purchaseRequests}
              onNewRequest={onNewRequest}
              onApprove={onApprove}
              onReject={onReject}
            />
          )}
          {activeTab === "report" && (
            <FinanceReportTab
              allTransactions={allTransactions}
              totalIncome={totalIncome}
              totalExpenditures={totalExpenditures}
              netBalance={netBalance}
              expendituresByCategory={expendituresByCategory}
            />
          )}
        </>
      )}
    </section>
  );
}
