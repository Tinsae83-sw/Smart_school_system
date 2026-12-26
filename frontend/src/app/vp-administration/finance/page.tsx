"use client";

import { useRouter } from "next/navigation";
import { FinanceBudgetOverview } from "@/components/finance/FinanceBudgetOverview";
import { FinanceHeader } from "@/components/finance/FinanceHeader";
import { FinanceInsights } from "@/components/finance/FinanceInsights";
import { FinanceModal } from "@/components/finance/FinanceModal";
import { FinanceQuickActions } from "@/components/finance/FinanceQuickActions";
import { FinanceRecentActivity } from "@/components/finance/FinanceRecentActivity";
import { FinanceStats } from "@/components/finance/FinanceStats";
import { FinanceBudgetTab } from "@/components/finance/FinanceBudgetTab";
import { FinanceExpendituresTab } from "@/components/finance/FinanceExpendituresTab";
import { FinanceIncomeTab } from "@/components/finance/FinanceIncomeTab";
import { FinanceRequestsTab } from "@/components/finance/FinanceRequestsTab";
import { FinanceReportTab } from "@/components/finance/FinanceReportTab";
import { FinanceTransactionsTab } from "@/components/finance/FinanceTransactionsTab";
import { ProcessPurchaseModal } from "@/components/finance/ProcessPurchaseModal";
import { useFinanceData } from "@/components/finance/useFinanceData";
import { useFinanceForm } from "@/components/finance/useFinanceForm";
import { useFinanceSummary } from "@/components/finance/useFinanceSummary";
import { useFinanceTranslations } from "@/components/finance/useFinanceTranslations";
import type { FinanceTab, PurchaseRequest } from "@/components/finance/types";
import { financeApi } from "@/lib/api";
import { getAuthenticatedRole } from "@/lib/auth";
import { VpFinanceDashboard } from "@/components/finance-module/VpFinanceDashboard";
import { useEffect, useState } from "react";

export type FinanceSection = "overview" | FinanceTab | "transactions";

const SECTION_WRAPPER =
  "scroll-mt-20 overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] dark:border-slate-700/80 dark:bg-slate-800/90";

type FinanceAnnouncement = {
  announcement_id: string | number;
  title: string;
  content: string;
  kind?: string;
  is_urgent?: boolean;
  severity?: string;
  created_by?: string;
  created_at: string;
};

export function FinanceWorkspace({ section = "overview", readOnly = false }: { section?: FinanceSection; readOnly?: boolean }) {
  const { t } = useFinanceTranslations();
  const router = useRouter();
  const {
    budgets,
    expenditures,
    income,
    purchaseRequests,
    loading,
    fetchData,
  } = useFinanceData();
  const summary = useFinanceSummary({ budgets, expenditures, income, purchaseRequests });
  const {
    showModal,
    modalType,
    formData,
    fieldErrors,
    openModal,
    closeModal,
    handleInputChange,
    handleSubmit,
  } = useFinanceForm(fetchData);
  const [announcements, setAnnouncements] = useState<FinanceAnnouncement[]>([]);
  const [processingRequest, setProcessingRequest] = useState<PurchaseRequest | null>(null);

  useEffect(() => {
    if (section !== "overview") return;
    financeApi.get("/announcements")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setAnnouncements(Array.isArray(data) ? data : []))
      .catch(() => setAnnouncements([]));
  }, [section]);

  const goToRequests = () => router.push("/finance/requests");

  const sectionContent = (() => {
    if (loading) {
      return (
        <div className="flex min-h-64 items-center justify-center p-8 text-sm text-slate-500 dark:text-slate-400">
          {t.loading}
        </div>
      );
    }
    switch (section) {
      case "budget":
        return <FinanceBudgetTab budgets={budgets} />;
      case "expenditures":
        return <FinanceExpendituresTab expenditures={expenditures} onAddExpenditure={readOnly ? undefined : () => openModal("expenditure")} />;
      case "income":
        return <FinanceIncomeTab income={income} onAddIncome={readOnly ? undefined : () => openModal("income")} />;
      case "requests":
        return (
          <FinanceRequestsTab
            purchaseRequests={purchaseRequests}
            onNewRequest={readOnly ? undefined : () => openModal("request")}
            onApprove={undefined}
            onReject={undefined}
            onProcess={readOnly ? undefined : setProcessingRequest}
          />
        );
      case "transactions":
        return (
          <FinanceTransactionsTab
            transactions={summary.allTransactions}
            totalIncome={summary.totalIncome}
            totalExpenditures={summary.totalExpenditures}
            netBalance={summary.netBalance}
          />
        );
      case "report":
        return (
          <FinanceReportTab
            allTransactions={summary.allTransactions}
            totalIncome={summary.totalIncome}
            totalExpenditures={summary.totalExpenditures}
            netBalance={summary.netBalance}
            expendituresByCategory={summary.expendituresByCategory}
          />
        );
      default:
        return null;
    }
  })();

  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      {section === "overview" && (
        <FinanceHeader
          pendingRequests={summary.pendingRequests}
          netBalance={summary.netBalance}
          budgetUtilization={summary.budgetUtilization}
          onReviewRequests={goToRequests}
          onAddExpenditure={() => openModal("expenditure")}
          onAddIncome={() => openModal("income")}
          readOnly={readOnly}
        />
      )}

      {section === "overview" ? (
        <>
          <FinanceStats
            totalBudget={summary.totalBudget}
            totalSpent={summary.totalSpent}
            totalRemaining={summary.totalRemaining}
            totalIncome={summary.totalIncome}
          />

          <FinanceInsights
            cashFlowData={summary.cashFlowData}
            incomeBySourceData={summary.incomeBySourceData}
            expendituresByCategory={summary.expendituresByCategory}
          />

          <section className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.8fr)]">
            <FinanceBudgetOverview
              totalBudget={summary.totalBudget}
              totalSpent={summary.totalSpent}
              totalRemaining={summary.totalRemaining}
              activeBudgets={summary.activeBudgets}
              budgetUtilization={summary.budgetUtilization}
            />
            {!readOnly && (
              <FinanceQuickActions
                onAddExpenditure={() => openModal("expenditure")}
                onAddIncome={() => openModal("income")}
                onNewRequest={() => openModal("request")}
              />
            )}
          </section>

          <FinanceRecentActivity activities={summary.recentActivity} />

          {announcements.length > 0 && (
            <section className={SECTION_WRAPPER}>
              <div className="border-b border-slate-200/80 px-6 py-4 dark:border-slate-800">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Announcements & Alerts</h2>
              </div>
              <div className="grid gap-3 p-6 md:grid-cols-2">
                {announcements.slice(0, 8).map((item) => (
                  <div
                    key={item.announcement_id}
                    className={`rounded-xl border p-4 ${
                      item.kind === "URGENT_ALERT" || item.is_urgent
                        ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-900/20"
                        : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</p>
                      {(item.kind === "URGENT_ALERT" || item.is_urgent) && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                          {item.severity || "Urgent"}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{item.content}</p>
                    <p className="mt-2 text-[10px] text-slate-400 dark:text-slate-500">
                      {item.created_by} · {new Date(item.created_at).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className={SECTION_WRAPPER}>{sectionContent}</div>
      )}

      {showModal && !readOnly && (
        <FinanceModal
          modalType={modalType}
          formData={formData}
          fieldErrors={fieldErrors}
          budgets={budgets}
          onInputChange={handleInputChange}
          onSubmit={handleSubmit}
          onClose={closeModal}
        />
      )}

      {processingRequest && !readOnly && (
        <ProcessPurchaseModal
          request={processingRequest}
          onClose={() => setProcessingRequest(null)}
          onProcessed={() => {
            setProcessingRequest(null);
            fetchData();
          }}
        />
      )}
    </div>
  );
}

export default function FinancePage() {
  // VP Administration gets the procurement/budget dashboard (UC-85, UC-111);
  // the Financial Officer keeps the shared read-only overview here.
  const [role, setRole] = useState<string | null>(null);
  useEffect(() => {
    setRole(getAuthenticatedRole());
  }, []);
  if (role === "VP_ADMINISTRATION") {
    return <VpFinanceDashboard />;
  }
  return <FinanceWorkspace section="overview" readOnly />;
}
