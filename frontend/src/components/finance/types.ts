import type { vpAdministrationTranslations } from "@/translations/vp-administration";

type EnFinancePage = (typeof vpAdministrationTranslations)["en"]["financePage"];

export type FinancePageTranslations = {
  [K in keyof EnFinancePage as EnFinancePage[K] extends string ? K : never]: string;
};

export type Budget = {
  budget_id: number;
  budget_name: string;
  academic_year: string;
  total_amount: number;
  allocated_amount: number;
  spent_amount: number;
  remaining_amount: number;
  status: string;
};

export type Expenditure = {
  expenditure_id: number;
  budget_id: number;
  category: string;
  description: string;
  amount: number;
  expenditure_date: string;
  status: string;
};

export type IncomeTransaction = {
  income_id: number;
  income_source: string;
  amount: number;
  description: string;
  income_date: string;
};

export type PurchaseRequest = {
  request_id: number;
  request_number: string;
  item_name: string;
  quantity: number;
  total_cost: number;
  category: string;
  priority: string;
  status: string;
  requester?: {
    full_name: string;
  };
};

export type FinanceTab = "budget" | "expenditures" | "income" | "requests" | "report";

export type FinanceTransactionDirection = "income" | "expense";

export type FinanceTransaction = {
  id: string;
  title: string;
  description: string;
  date: string;
  amount: number;
  direction: FinanceTransactionDirection;
};

export type FinanceCashFlowPoint = {
  name: string;
  income: number;
  expenditure: number;
};

export type FinanceSummary = {
  totalBudget: number;
  totalSpent: number;
  totalRemaining: number;
  totalIncome: number;
  totalExpenditures: number;
  pendingRequests: number;
  activeBudgets: number;
  budgetUtilization: number;
  netBalance: number;
  allTransactions: FinanceTransaction[];
  recentActivity: FinanceTransaction[];
  expendituresByCategory: { name: string; value: number }[];
  cashFlowData: FinanceCashFlowPoint[];
  incomeBySourceData: { name: string; value: number }[];
};
