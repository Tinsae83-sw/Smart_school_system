"use client";

import { useMemo } from "react";
import type {
  Budget,
  Expenditure,
  FinanceCashFlowPoint,
  FinanceSummary,
  FinanceTransaction,
  IncomeTransaction,
  PurchaseRequest,
} from "./types";
import { translateFinanceValue } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Params = {
  budgets: Budget[];
  expenditures: Expenditure[];
  income: IncomeTransaction[];
  purchaseRequests: PurchaseRequest[];
};

export function useFinanceSummary({ budgets, expenditures, income, purchaseRequests }: Params): FinanceSummary {
  const { language, t } = useFinanceTranslations();

  const totalBudget = budgets.reduce((total, budget) => total + Number(budget.total_amount || 0), 0);
  const totalSpent = budgets.reduce((total, budget) => total + Number(budget.spent_amount || 0), 0);
  const totalRemaining = budgets.reduce((total, budget) => total + Number(budget.remaining_amount || 0), 0);
  const totalIncome = income.reduce((total, transaction) => total + Number(transaction.amount || 0), 0);
  const totalExpenditures = expenditures.reduce((total, transaction) => total + Number(transaction.amount || 0), 0);
  const pendingRequests = purchaseRequests.filter((request) => request.status === "PENDING").length;
  const activeBudgets = budgets.filter((budget) => budget.status === "ACTIVE").length;
  const budgetUtilization = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;
  const netBalance = totalIncome - totalExpenditures;

  const allTransactions = useMemo<FinanceTransaction[]>(
    () =>
      [
        ...income.map((transaction) => ({
          id: `income-${transaction.income_id}`,
          title: translateFinanceValue(transaction.income_source, t),
          description: transaction.description,
          date: transaction.income_date,
          amount: Number(transaction.amount || 0),
          direction: "income" as const,
        })),
        ...expenditures.map((transaction) => ({
          id: `expense-${transaction.expenditure_id}`,
          title: translateFinanceValue(transaction.category, t),
          description: transaction.description,
          date: transaction.expenditure_date,
          amount: Number(transaction.amount || 0),
          direction: "expense" as const,
        })),
      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [income, expenditures, t]
  );

  const recentActivity = allTransactions.slice(0, 5);

  const expendituresByCategory = useMemo(
    () =>
      Array.from(
        expenditures.reduce((totals, transaction) => {
          const category = translateFinanceValue(transaction.category, t);
          totals.set(category, (totals.get(category) ?? 0) + Number(transaction.amount || 0));
          return totals;
        }, new Map<string, number>())
      )
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value),
    [expenditures, t]
  );

  const cashFlowData = useMemo<FinanceCashFlowPoint[]>(() => {
    const byMonth = new Map<string, FinanceCashFlowPoint & { key: string }>();
    const formatter = new Intl.DateTimeFormat(language === "am" ? "am-ET" : "en-ET", {
      month: "short",
      year: "numeric",
    });

    allTransactions.forEach((transaction) => {
      const date = new Date(transaction.date);
      if (Number.isNaN(date.getTime())) return;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const entry = byMonth.get(key) ?? { key, name: formatter.format(date), income: 0, expenditure: 0 };
      if (transaction.direction === "income") {
        entry.income += transaction.amount;
      } else {
        entry.expenditure += transaction.amount;
      }
      byMonth.set(key, entry);
    });

    return Array.from(byMonth.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((entry) => ({ name: entry.name, income: entry.income, expenditure: entry.expenditure }));
  }, [allTransactions, language]);

  const incomeBySourceData = useMemo(
    () =>
      Array.from(
        income.reduce((totals, transaction) => {
          const source = translateFinanceValue(transaction.income_source, t);
          totals.set(source, (totals.get(source) ?? 0) + Number(transaction.amount || 0));
          return totals;
        }, new Map<string, number>())
      )
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value),
    [income, t]
  );

  return {
    totalBudget,
    totalSpent,
    totalRemaining,
    totalIncome,
    totalExpenditures,
    pendingRequests,
    activeBudgets,
    budgetUtilization,
    netBalance,
    allTransactions,
    recentActivity,
    expendituresByCategory,
    cashFlowData,
    incomeBySourceData,
  };
}
