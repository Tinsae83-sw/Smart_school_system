"use client";

import { FinanceBudgetOverview } from "@/components/finance/FinanceBudgetOverview";
import { FinanceHeader } from "@/components/finance/FinanceHeader";
import { FinanceInsights } from "@/components/finance/FinanceInsights";
import { FinanceModal } from "@/components/finance/FinanceModal";
import { FinanceQuickActions } from "@/components/finance/FinanceQuickActions";
import { FinanceRecentActivity } from "@/components/finance/FinanceRecentActivity";
import { FinanceStats } from "@/components/finance/FinanceStats";
import { FinanceTabs } from "@/components/finance/FinanceTabs";
import { useFinanceData } from "@/components/finance/useFinanceData";
import { useFinanceForm } from "@/components/finance/useFinanceForm";
import { useFinanceSummary } from "@/components/finance/useFinanceSummary";
import { useFinanceTabs } from "@/components/finance/useFinanceTabs";

export default function FinancePage() {
  const {
    budgets,
    expenditures,
    income,
    purchaseRequests,
    loading,
    fetchData,
    updatePurchaseRequest,
  } = useFinanceData();
  const summary = useFinanceSummary({ budgets, expenditures, income, purchaseRequests });
  const { activeTab, selectTab } = useFinanceTabs();
  const {
    showModal,
    modalType,
    formData,
    openModal,
    closeModal,
    handleInputChange,
    handleSubmit,
  } = useFinanceForm(fetchData);

  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      <FinanceHeader
        pendingRequests={summary.pendingRequests}
        netBalance={summary.netBalance}
        budgetUtilization={summary.budgetUtilization}
        onReviewRequests={() => selectTab("requests")}
        onAddExpenditure={() => openModal("expenditure")}
        onAddIncome={() => openModal("income")}
      />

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
        <FinanceQuickActions
          onAddExpenditure={() => openModal("expenditure")}
          onAddIncome={() => openModal("income")}
          onNewRequest={() => openModal("request")}
        />
      </section>

      <FinanceRecentActivity activities={summary.recentActivity} />

      <FinanceTabs
        activeTab={activeTab}
        onSelectTab={selectTab}
        loading={loading}
        budgets={budgets}
        expenditures={expenditures}
        income={income}
        purchaseRequests={purchaseRequests}
        allTransactions={summary.allTransactions}
        totalIncome={summary.totalIncome}
        totalExpenditures={summary.totalExpenditures}
        netBalance={summary.netBalance}
        expendituresByCategory={summary.expendituresByCategory}
        onAddExpenditure={() => openModal("expenditure")}
        onAddIncome={() => openModal("income")}
        onNewRequest={() => openModal("request")}
        onApprove={(requestId) => updatePurchaseRequest(requestId, "approve")}
        onReject={(requestId) => updatePurchaseRequest(requestId, "reject")}
      />

      {showModal && (
        <FinanceModal
          modalType={modalType}
          formData={formData}
          budgets={budgets}
          onInputChange={handleInputChange}
          onSubmit={handleSubmit}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
