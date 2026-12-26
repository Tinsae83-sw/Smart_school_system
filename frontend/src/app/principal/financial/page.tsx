"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { principalTranslations } from "@/translations/principal";
import { principalApi } from "@/lib/api";
import { triggerPrincipalNotificationRefresh } from "@/lib/principalValidation";
import { v, validateField, type Validator } from "@/lib/validation";
import { BudgetOverviewPanel } from "@/components/finance-module/BudgetOverviewPanel";
import { PrincipalProposalReview } from "@/components/finance-module/PrincipalProposalReview";
import { financeModuleTranslations } from "@/translations/finance-module";

type FinancialSummary = {
  budget_id?: number | null;
  budget_name?: string | null;
  total_budget: number;
  allocated_amount?: number;
  spent: number;
  remaining: number;
  utilization_rate: string;
  fiscal_year: string | null;
};

type BudgetAllocation = {
  allocation_id: number;
  category: string;
  allocated_amount: number;
  spent_amount: number;
  remaining_amount: number;
  fiscal_year: string;
  status?: string;
  note?: string | null;
  proposed_by?: string;
};

type Expense = {
  expense_id: number;
  budget_id?: number;
  budget_name?: string | null;
  academic_year?: string | null;
  description: string;
  amount: number;
  category: string;
  date: string;
  status: string;
  approved_by?: string | null;
};

type IncomeTransaction = {
  income_id: number;
  budget_id?: number | null;
  income_source: string;
  amount: number;
  description: string;
  date: string;
  reference?: string | null;
};

type FinanceLedgerEntry = {
  id: string;
  type: "INCOME" | "EXPENSE";
  date: string;
  description: string;
  category: string;
  amount: number;
  status?: string;
};

type PurchaseRequest = {
  request_id: number;
  request_number: string;
  item_name: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  category: string;
  priority: string;
  status: string;
  justification: string;
  requested_by_name?: string;
  requester?: { full_name?: string };
  department_name?: string | null;
  rejection_reason?: string | null;
  required_date?: string | null;
  actual_cost?: number | null;
  created_at: string;
};

type FacilityBooking = {
  booking_id: number;
  facility_id: number;
  facility_name: string;
  facility_type: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  purpose: string;
  booked_by_name: string;
  status: string;
};

type FinanceReportExpenditure = {
  expenditure_id: number;
  category: string;
  description: string;
  amount: number;
  date: string;
  status: string;
};

type FinanceReportIncome = {
  income_id: number;
  source: string;
  description: string;
  amount: number;
  date: string;
  reference?: string | null;
};

type FinanceReportPurchaseRequest = {
  request_id: number;
  request_number: string;
  item_name: string;
  category: string;
  total_cost: number;
  status: string;
  created_at: string;
};

type FinanceReportPayload = {
  error?: string;
  generated_at: string;
  fiscal_year?: string | null;
  budget_name?: string | null;
  summary?: {
    total_budget: number;
    allocated_amount: number;
    spent_amount: number;
    remaining_amount: number;
    total_income: number;
  };
  allocations?: BudgetAllocation[];
  expenditures?: FinanceReportExpenditure[];
  income?: FinanceReportIncome[];
  purchase_requests?: FinanceReportPurchaseRequest[];
};

const BUDGET_CATEGORIES = [
  "SALARIES",
  "MATERIALS",
  "INFRASTRUCTURE",
  "MAINTENANCE",
  "EQUIPMENT",
  "EXTRACURRICULAR",
  "UTILITIES",
  "OTHER",
];

function StatusBadge({ status }: { status?: string }) {
  const normalized = (status || "APPROVED").toUpperCase();
  const styles =
    normalized === "APPROVED"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800"
      : normalized === "PENDING"
      ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800"
      : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles}`}>
      {normalized}
    </span>
  );
}

function escapeCsvCell(value: unknown): string {
  const s = String(value ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export default function FinancialOversightPage() {
  const { language } = useLanguage();
  const t = principalTranslations[language];
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [allocations, setAllocations] = useState<BudgetAllocation[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomeTransactions, setIncomeTransactions] = useState<IncomeTransaction[]>([]);
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [facilityBookings, setFacilityBookings] = useState<FacilityBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingKey, setProcessingKey] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "allocations" | "budgets" | "expenses" | "transactions" | "requests" | "facilities">("overview");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Set Yearly Budget modal state
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [savingBudget, setSavingBudget] = useState(false);
  const [budgetForm, setBudgetForm] = useState({
    budget_name: "Annual School Operating Budget",
    academic_year: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    total_amount: "",
  });
  const [budgetCategoryRows, setBudgetCategoryRows] = useState<{ category: string; allocated_amount: string }[]>([
    { category: "SALARIES", allocated_amount: "" },
    { category: "MATERIALS", allocated_amount: "" },
    { category: "MAINTENANCE", allocated_amount: "" },
  ]);
  const [budgetError, setBudgetError] = useState("");
  const [budgetFieldErrors, setBudgetFieldErrors] = useState<Record<string, string>>({});

  const budgetFieldValidators: Record<string, Validator[]> = {
    budget_name: [v.required("Budget title"), v.maxLength(200, "Budget title")],
    academic_year: [v.required("Academic year"), v.minLength(4, "Academic year")],
    total_amount: [v.required("Total budget"), v.positive("Total budget")],
  };

  function handleBudgetFieldBlur(field: string) {
    const validators = budgetFieldValidators[field];
    if (!validators) return;
    const value = (budgetForm as unknown as Record<string, unknown>)[field];
    const message = validateField(value, validators, budgetForm as unknown as Record<string, unknown>);
    setBudgetFieldErrors((prev) => ({ ...prev, [field]: message ?? "" }));
  }

  // Allocation flag/reject modal state
  const [rejectingAllocation, setRejectingAllocation] = useState<BudgetAllocation | null>(null);
  const [rejectionNote, setRejectionNote] = useState("");
  const [purchaseDecision, setPurchaseDecision] = useState<{ request: PurchaseRequest; decision: "APPROVED" | "REJECTED" } | null>(null);
  const [decisionComments, setDecisionComments] = useState("");
  const [isDeciding, setIsDeciding] = useState(false);
  const [downloadingReport, setDownloadingReport] = useState(false);

  async function fetchFinancialData() {
    setLoading(true);
    try {
      const [summaryRes, allocationsRes, expensesRes, incomeRes, requestsRes, facilitiesRes] = await Promise.all([
        principalApi.get("/financial/summary"),
        principalApi.get("/financial/allocations"),
        principalApi.get("/financial/expenses"),
        principalApi.get("/financial/income"),
        principalApi.get("/financial/purchase-requests/detailed"),
        principalApi.get("/financial/facilities"),
      ]);

      if (summaryRes.ok) {
        const s = await summaryRes.json();
        setSummary(s);
        if (s?.fiscal_year) {
          setBudgetForm((prev) => ({
            ...prev,
            budget_name: s.budget_name || prev.budget_name,
            academic_year: s.fiscal_year,
            total_amount: s.total_budget ? String(s.total_budget) : prev.total_amount,
          }));
        }
      }
      if (allocationsRes.ok) setAllocations(await allocationsRes.json());
      if (expensesRes.ok) setExpenses(await expensesRes.json());
      if (incomeRes.ok) setIncomeTransactions(await incomeRes.json());
      if (requestsRes.ok) setPurchaseRequests(await requestsRes.json());
      if (facilitiesRes.ok) setFacilityBookings(await facilitiesRes.json());
    } catch (error) {
      console.error(error);
      setStatusMessage({
        type: "error",
        message: language === "am" ? "የፋይናንስ መረጃን መጫን አልተቻለም።" : "Failed to load financial data.",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchFinancialData();
  }, []);

  async function handleSaveYearlyBudget(e: React.FormEvent) {
    e.preventDefault();
    setBudgetError("");

    const fieldErrs: Record<string, string> = {};
    for (const [field, rules] of Object.entries(budgetFieldValidators)) {
      const msg = validateField(
        (budgetForm as unknown as Record<string, unknown>)[field],
        rules,
        budgetForm as unknown as Record<string, unknown>,
      );
      if (msg) fieldErrs[field] = msg;
    }
    setBudgetFieldErrors(fieldErrs);
    if (Object.keys(fieldErrs).length > 0) return;

    const year = budgetForm.academic_year.trim();
    const total = Number(budgetForm.total_amount);
    if (!year || year.length < 4) {
      setBudgetError("Academic / Fiscal year is required (e.g. 2025-2026).");
      return;
    }
    if (!Number.isFinite(total) || total <= 0) {
      setBudgetError("Yearly budget total amount must be greater than 0.");
      return;
    }

    const filledRows = budgetCategoryRows
      .filter((r) => r.allocated_amount.trim() !== "")
      .map((r) => ({ category: r.category, allocated_amount: Number(r.allocated_amount) }));

    for (const row of filledRows) {
      if (!Number.isFinite(row.allocated_amount) || row.allocated_amount <= 0) {
        setBudgetError(`Amount for ${row.category} must be greater than 0.`);
        return;
      }
    }

    const allocatedSum = filledRows.reduce((s, r) => s + r.allocated_amount, 0);
    if (allocatedSum > total) {
      setBudgetError(`Total category allocations (${formatCurrency(allocatedSum)}) exceed yearly budget (${formatCurrency(total)}).`);
      return;
    }

    setSavingBudget(true);
    try {
      const res = await principalApi.post("/financial/budget", {
        budget_name: budgetForm.budget_name.trim(),
        academic_year: year,
        total_amount: total,
        allocations: filledRows,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setShowBudgetModal(false);
        setBudgetFieldErrors({});
        setStatusMessage({ type: "success", message: data.message || "Yearly budget saved successfully." });
        triggerPrincipalNotificationRefresh();
        await fetchFinancialData();
      } else {
        setBudgetError(data.error || "Failed to save yearly budget.");
      }
    } catch {
      setBudgetError("Network error while saving yearly budget.");
    } finally {
      setSavingBudget(false);
    }
  }

  async function handleAllocationDecision(allocation: BudgetAllocation, approval: boolean, note?: string) {
    setProcessingKey(`alloc-${allocation.allocation_id}`);
    try {
      const res = await principalApi.put(`/financial/allocations/${allocation.allocation_id}/approve`, {
        approval,
        note: note || undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({
          type: "success",
          message: `${allocation.category} allocation ${approval ? "approved" : "flagged/rejected"}.`,
        });
        setRejectingAllocation(null);
        setRejectionNote("");
        triggerPrincipalNotificationRefresh();
        await fetchFinancialData();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to update allocation status." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to update allocation status." });
    } finally {
      setProcessingKey(null);
    }
  }

  async function handleExpenseDecision(expenseId: number, approval: boolean) {
    setProcessingKey(`exp-${expenseId}`);
    try {
      const res = await principalApi.put(`/financial/expenditures/${expenseId}/approve`, { approval });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({
          type: "success",
          message: `Expenditure ${approval ? "approved" : "rejected"} successfully.`,
        });
        triggerPrincipalNotificationRefresh();
        await fetchFinancialData();
      } else {
        setStatusMessage({
          type: "error",
          message: data.error || "Failed to process expenditure decision.",
        });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to process expenditure decision." });
    } finally {
      setProcessingKey(null);
    }
  }

  function openPurchaseDecision(request: PurchaseRequest, decision: "APPROVED" | "REJECTED") {
    setPurchaseDecision({ request, decision });
    setDecisionComments("");
    setStatusMessage(null);
  }

  async function confirmPurchaseDecision() {
    if (!purchaseDecision) return;
    const { request, decision } = purchaseDecision;
    const approval = decision === "APPROVED";
    const comments = decisionComments.trim();
    const fmT = financeModuleTranslations[language === "am" ? "am" : "en"];
    if (!approval && comments.length < 3) {
      setStatusMessage({ type: "error", message: fmT.required });
      return;
    }
    const requestId = request.request_id;
    setProcessingKey(`pr-${requestId}`);
    setIsDeciding(true);
    try {
      const res = await principalApi.post(`/financial/purchase-requests/${requestId}/review`, {
        decision,
        comments: comments || undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({
          type: "success",
          message: `Purchase request ${approval ? "approved" : "rejected"} successfully.`,
        });
        triggerPrincipalNotificationRefresh();
        setPurchaseDecision(null);
        await fetchFinancialData();
      } else {
        setStatusMessage({ type: "error", message: data.error || data.message || "Failed to update purchase request." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to update purchase request." });
    } finally {
      setProcessingKey(null);
      setIsDeciding(false);
    }
  }

  async function handleFacilityDecision(bookingId: number, approval: boolean) {
    setProcessingKey(`fac-${bookingId}`);
    try {
      const res = await principalApi.put(`/financial/facilities/${bookingId}/approve`, { approval });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({
          type: "success",
          message: `Facility booking ${approval ? "approved" : "rejected"} successfully.`,
        });
        triggerPrincipalNotificationRefresh();
        await fetchFinancialData();
      } else {
        setStatusMessage({
          type: "error",
          message: data.error || "Failed to process facility booking decision.",
        });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to process facility booking decision." });
    } finally {
      setProcessingKey(null);
    }
  }

  async function handleDownloadFinanceReport() {
    setDownloadingReport(true);
    try {
      const res = await principalApi.get("/financial/report");
      const report = (await res.json()) as FinanceReportPayload;
      if (!res.ok) {
        setStatusMessage({ type: "error", message: report.error || "Failed to generate finance report." });
        return;
      }

      const lines: string[] = [
        `Smart School Connect - Financial Oversight Report`,
        `Fiscal Year,${escapeCsvCell(report.fiscal_year)},Budget Name,${escapeCsvCell(report.budget_name)}`,
        `Generated At,${escapeCsvCell(new Date(report.generated_at).toLocaleString())}`,
        ``,
        `SUMMARY METRICS`,
        `Total Budget,Allocated Amount,Spent Amount,Remaining Amount,Total Income`,
        `${report.summary?.total_budget ?? 0},${report.summary?.allocated_amount ?? 0},${report.summary?.spent_amount ?? 0},${report.summary?.remaining_amount ?? 0},${report.summary?.total_income ?? 0}`,
        ``,
        `BUDGET ALLOCATIONS`,
        `Category,Allocated (ETB),Spent (ETB),Remaining (ETB),Status,Note`,
        ...(report.allocations || []).map((a: BudgetAllocation) =>
          [a.category, a.allocated_amount, a.spent_amount, a.remaining_amount, a.status || "APPROVED", a.note || ""]
            .map(escapeCsvCell)
            .join(",")
        ),
        ``,
        `EXPENDITURES`,
        `ID,Category,Description,Amount (ETB),Date,Status`,
        ...(report.expenditures || []).map((ex) =>
          [ex.expenditure_id, ex.category, ex.description, ex.amount, new Date(ex.date).toLocaleDateString(), ex.status]
            .map(escapeCsvCell)
            .join(",")
        ),
        ``,
        `INCOME`,
        `ID,Source,Description,Amount (ETB),Date,Reference`,
        ...(report.income || []).map((inc) =>
          [inc.income_id, inc.source, inc.description, inc.amount, new Date(inc.date).toLocaleDateString(), inc.reference || ""]
            .map(escapeCsvCell)
            .join(",")
        ),
        ``,
        `PURCHASE REQUESTS`,
        `Request #,Item,Category,Total Cost (ETB),Status,Date`,
        ...(report.purchase_requests || []).map((pr) =>
          [pr.request_number, pr.item_name, pr.category, pr.total_cost, pr.status, new Date(pr.created_at).toLocaleDateString()]
            .map(escapeCsvCell)
            .join(",")
        ),
      ];

      const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `finance_report_${report.fiscal_year || "school"}_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setStatusMessage({ type: "success", message: "Finance report downloaded successfully." });
    } catch {
      setStatusMessage({ type: "error", message: "Failed to download finance report." });
    } finally {
      setDownloadingReport(false);
    }
  }

  function formatCurrency(value: number) {
    return new Intl.NumberFormat("et-ET", {
      style: "currency",
      currency: "ETB",
      maximumFractionDigits: 2,
    }).format(value || 0);
  }

  const pendingAllocationsCount = allocations.filter((a) => a.status === "PENDING").length;
  const pendingExpensesCount = expenses.filter((e) => e.status === "PENDING").length;
  const pendingRequestsCount = purchaseRequests.filter((p) => p.status === "PENDING").length;
  const pendingFacilitiesCount = facilityBookings.filter((f) => f.status === "PENDING").length;

  const financeLedgerEntries: FinanceLedgerEntry[] = [
    ...incomeTransactions.map((income) => ({
      id: `income-${income.income_id}`,
      type: "INCOME" as const,
      date: income.date,
      description: income.description,
      category: income.income_source.replace(/_/g, " "),
      amount: Number(income.amount || 0),
    })),
    ...expenses.map((expense) => ({
      id: `expense-${expense.expense_id}`,
      type: "EXPENSE" as const,
      date: expense.date,
      description: expense.description,
      category: expense.category,
      amount: Number(expense.amount || 0),
      status: expense.status,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const totalIncomeAmount = incomeTransactions.reduce((sum, income) => sum + Number(income.amount || 0), 0);
  const totalExpenditureAmount = expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);

  return (
    <div className="space-y-5">
      {/* Header & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-slate-900 dark:text-white">{t.financialOversight}</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{t.financialSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadFinanceReport}
            disabled={downloadingReport}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-xs disabled:opacity-50"
          >
            <svg className="w-4 h-4 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
            {downloadingReport ? "Preparing..." : "Download Finance Report"}
          </button>
          <button
            type="button"
            onClick={() => {
              setBudgetError("");
              setBudgetFieldErrors({});
              setShowBudgetModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Set Yearly Budget
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-sm border ${
            statusMessage.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800"
              : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800"
          }`}
        >
          <span>{statusMessage.message}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-xs font-semibold opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* Compact Segmented Tab Bar */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 p-1 border border-slate-200 dark:border-slate-700">
        {[
          { key: "overview" as const, label: t.overview, badge: 0 },
          { key: "allocations" as const, label: t.budgetAllocations, badge: pendingAllocationsCount },
          { key: "budgets" as const, label: financeModuleTranslations[language === "am" ? "am" : "en"].budgetProposals, badge: 0 },
          { key: "expenses" as const, label: `${t.expenses} (${expenses.length})`, badge: pendingExpensesCount },
          { key: "transactions" as const, label: `${t.incomeAndExpenditure} (${financeLedgerEntries.length})`, badge: 0 },
          { key: "requests" as const, label: `Purchase Requests (${purchaseRequests.length})`, badge: pendingRequestsCount },
          { key: "facilities" as const, label: `Facilities (${facilityBookings.length})`, badge: pendingFacilitiesCount },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === tab.key
                ? "bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <span>{tab.label}</span>
            {tab.badge > 0 && (
              <span className="inline-flex min-w-[1.2rem] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-bold text-slate-900">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl bg-white dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
          {t.loadingPage}
        </div>
      ) : (
        <>
          {activeTab === "overview" && (
            <div className="space-y-4">
              {summary && summary.total_budget > 0 ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.totalBudget}</p>
                      <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">{formatCurrency(summary.total_budget)}</p>
                      <p className="text-[11px] text-slate-400 mt-1">{t.fiscalYear}: {summary.fiscal_year}</p>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.spent}</p>
                      <p className="text-xl font-bold text-rose-600 mt-1">{formatCurrency(summary.spent)}</p>
                      <p className="text-[11px] text-slate-400 mt-1">{summary.utilization_rate} {t.utilized}</p>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.remaining}</p>
                      <p className="text-xl font-bold text-emerald-600 mt-1">{formatCurrency(summary.remaining)}</p>
                      <p className="text-[11px] text-slate-400 mt-1">{t.availableBalance}</p>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.utilizationRate}</p>
                      <p className="text-xl font-bold text-teal-700 dark:text-teal-300 mt-1">{summary.utilization_rate}</p>
                      <p className="text-[11px] text-slate-400 mt-1">{summary.budget_name || t.budgetEfficiency}</p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t.budgetUtilization}</span>
                      <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">{summary.utilization_rate}</span>
                    </div>
                    <div className="h-2.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-600 rounded-full transition-all"
                        style={{ width: `${Math.min(100, parseFloat(summary.utilization_rate) || 0)}%` }}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-xl bg-white dark:bg-slate-800 p-8 text-center border border-slate-200 dark:border-slate-700">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No active yearly budget set yet.</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Insert the school&apos;s annual budget to start tracking allocations and expenses.</p>
                  <button
                    type="button"
                    onClick={() => setShowBudgetModal(true)}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    Set Yearly Budget Now
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "allocations" && (
            <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <h2 className="text-slate-900 dark:text-white">{t.budgetAllocations}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Approve or detect/flag budget allocations proposed by Finance Officer</p>
                </div>
              </div>
              {allocations.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.noAllocations}</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700/70">
                      <tr className="text-left">
                        <th className="px-5">{t.category}</th>
                        <th className="px-5">{t.allocated}</th>
                        <th className="px-5">{t.spent}</th>
                        <th className="px-5">{t.remaining}</th>
                        <th className="px-5">{t.utilization}</th>
                        <th className="px-5">{t.status}</th>
                        <th className="px-5 text-right">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {allocations.map((allocation) => {
                        const utilization =
                          allocation.allocated_amount > 0
                            ? ((allocation.spent_amount / allocation.allocated_amount) * 100).toFixed(1)
                            : "0.0";
                        return (
                          <tr key={allocation.allocation_id}>
                            <td className="px-5 text-sm font-semibold text-slate-900 dark:text-white">
                              {allocation.category}
                              {allocation.note && (
                                <span className="block text-[11px] font-normal text-rose-600 dark:text-rose-400 mt-0.5">
                                  Note: {allocation.note}
                                </span>
                              )}
                            </td>
                            <td className="px-5 text-sm text-slate-600 dark:text-slate-300">{formatCurrency(allocation.allocated_amount)}</td>
                            <td className="px-5 text-sm text-slate-600 dark:text-slate-300">{formatCurrency(allocation.spent_amount)}</td>
                            <td className="px-5 text-sm font-medium text-emerald-700 dark:text-emerald-300">{formatCurrency(allocation.remaining_amount)}</td>
                            <td className="px-5">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-20 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      parseFloat(utilization) > 90
                                        ? "bg-rose-500"
                                        : parseFloat(utilization) > 70
                                        ? "bg-amber-500"
                                        : "bg-teal-600"
                                    }`}
                                    style={{ width: `${Math.min(100, parseFloat(utilization))}%` }}
                                  />
                                </div>
                                <span className="text-xs text-slate-600 dark:text-slate-400">{utilization}%</span>
                              </div>
                            </td>
                            <td className="px-5">
                              <StatusBadge status={allocation.status} />
                            </td>
                            <td className="px-5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {allocation.status !== "APPROVED" && (
                                  <button
                                    type="button"
                                    disabled={processingKey === `alloc-${allocation.allocation_id}`}
                                    onClick={() => handleAllocationDecision(allocation, true)}
                                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                  >
                                    Approve
                                  </button>
                                )}
                                {allocation.status !== "REJECTED" && (
                                  <button
                                    type="button"
                                    disabled={processingKey === `alloc-${allocation.allocation_id}`}
                                    onClick={() => {
                                      setRejectingAllocation(allocation);
                                      setRejectionNote("");
                                    }}
                                    className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50"
                                  >
                                    Flag / Reject
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "budgets" && (
            <div className="space-y-6">
              <BudgetOverviewPanel apiGet={(p) => principalApi.get(p)} overviewPath="/financial/budget-overview" />
              <PrincipalProposalReview />
            </div>
          )}

          {activeTab === "expenses" && (
            <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-slate-900 dark:text-white">{t.recentExpenses}</h2>
              </div>
              {expenses.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.noExpenses}</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700/70">
                      <tr className="text-left">
                        <th className="px-5">{t.description}</th>
                        <th className="px-5">{t.category}</th>
                        <th className="px-5">{t.amount}</th>
                        <th className="px-5">{t.date}</th>
                        <th className="px-5">{t.status}</th>
                        <th className="px-5 text-right">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {expenses.map((expense) => (
                        <tr key={expense.expense_id}>
                          <td className="px-5 text-sm font-medium text-slate-900 dark:text-white">{expense.description}</td>
                          <td className="px-5 text-xs font-medium text-slate-500 dark:text-slate-400">{expense.category}</td>
                          <td className="px-5 text-sm font-semibold text-slate-900 dark:text-white">{formatCurrency(expense.amount)}</td>
                          <td className="px-5 text-xs text-slate-500 dark:text-slate-400">{new Date(expense.date).toLocaleDateString()}</td>
                          <td className="px-5">
                            <StatusBadge status={expense.status} />
                          </td>
                          <td className="px-5 text-right">
                            {expense.status === "PENDING" ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleExpenseDecision(expense.expense_id, true)}
                                  disabled={processingKey === `exp-${expense.expense_id}`}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  {t.approve}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleExpenseDecision(expense.expense_id, false)}
                                  disabled={processingKey === `exp-${expense.expense_id}`}
                                  className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">{expense.approved_by || "Reviewed"}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "transactions" && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.totalIncome}</p>
                  <p className="text-xl font-bold text-emerald-600 mt-1">{formatCurrency(totalIncomeAmount)}</p>
                  <p className="text-[11px] text-slate-400 mt-1">{incomeTransactions.length} {t.income.toLowerCase()}</p>
                </div>
                <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.totalExpenditure}</p>
                  <p className="text-xl font-bold text-rose-600 mt-1">{formatCurrency(totalExpenditureAmount)}</p>
                  <p className="text-[11px] text-slate-400 mt-1">{expenses.length} {t.expenses.toLowerCase()}</p>
                </div>
                <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.netBalance}</p>
                  <p className={`text-xl font-bold mt-1 ${totalIncomeAmount - totalExpenditureAmount >= 0 ? "text-teal-700 dark:text-teal-300" : "text-rose-600"}`}>
                    {formatCurrency(totalIncomeAmount - totalExpenditureAmount)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">{t.allRecordedTransactions}</p>
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
                  <h2 className="text-slate-900 dark:text-white">{t.incomeAndExpenditure}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.allIncomeExpenditureDescription}</p>
                </div>
                {financeLedgerEntries.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.noTransactions}</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full">
                      <thead className="bg-slate-50 dark:bg-slate-700/70">
                        <tr className="text-left">
                          <th className="px-5">{t.date}</th>
                          <th className="px-5">{t.type}</th>
                          <th className="px-5">{t.description}</th>
                          <th className="px-5">{t.category}</th>
                          <th className="px-5">{t.amount}</th>
                          <th className="px-5">{t.status}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                        {financeLedgerEntries.map((entry) => (
                          <tr key={entry.id}>
                            <td className="px-5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {new Date(entry.date).toLocaleDateString()}
                            </td>
                            <td className="px-5">
                              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                entry.type === "INCOME"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800"
                                  : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800"
                              }`}>
                                {entry.type === "INCOME" ? t.income : t.expenditure}
                              </span>
                            </td>
                            <td className="px-5 text-sm font-medium text-slate-900 dark:text-white">{entry.description}</td>
                            <td className="px-5 text-xs font-medium text-slate-500 dark:text-slate-400">{entry.category}</td>
                            <td className={`px-5 text-sm font-semibold whitespace-nowrap ${entry.type === "INCOME" ? "text-emerald-700 dark:text-emerald-300" : "text-slate-900 dark:text-white"}`}>
                              {entry.type === "INCOME" ? "+" : "-"}{formatCurrency(entry.amount)}
                            </td>
                            <td className="px-5">
                              {entry.status ? <StatusBadge status={entry.status} /> : <span className="text-xs text-slate-400">—</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "requests" && (
            <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-slate-900 dark:text-white">Finance Officer Purchase Requests</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Review and approve procurement and budget requests submitted by Finance</p>
              </div>
              {purchaseRequests.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">No purchase requests found.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700/70">
                      <tr className="text-left">
                        <th className="px-5">Request #</th>
                        <th className="px-5">Item</th>
                        <th className="px-5">Category</th>
                        <th className="px-5">Total Cost</th>
                        <th className="px-5">Requested By</th>
                        <th className="px-5">{t.status}</th>
                        <th className="px-5 text-right">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {purchaseRequests.map((pr) => (
                        <tr key={pr.request_id}>
                          <td className="px-5 text-xs font-mono text-slate-600 dark:text-slate-300">{pr.request_number}</td>
                          <td className="px-5 text-sm font-medium text-slate-900 dark:text-white">
                            {pr.item_name}
                            <span className="block text-[11px] text-slate-400">Qty: {pr.quantity}</span>
                          </td>
                          <td className="px-5 text-xs text-slate-500 dark:text-slate-400">{pr.category}</td>
                          <td className="px-5 text-sm font-semibold text-slate-900 dark:text-white">{formatCurrency(pr.total_cost)}</td>
                          <td className="px-5 text-xs text-slate-500 dark:text-slate-400">
                            {pr.requester?.full_name || pr.requested_by_name || "—"}
                            {pr.department_name ? <span className="block text-[10px] text-slate-400">{pr.department_name}</span> : null}
                          </td>
                          <td className="px-5">
                            <StatusBadge status={pr.status} />
                          </td>
                          <td className="px-5 text-right">
                            {pr.status === "PENDING" && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openPurchaseDecision(pr, "APPROVED")}
                                  disabled={processingKey === `pr-${pr.request_id}`}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  {t.approve}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openPurchaseDecision(pr, "REJECTED")}
                                  disabled={processingKey === `pr-${pr.request_id}`}
                                  className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "facilities" && (
            <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-slate-900 dark:text-white">Facility Bookings</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Review and approve school facility reservation requests</p>
              </div>
              {facilityBookings.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">No facility bookings found.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700/70">
                      <tr className="text-left">
                        <th className="px-5">Facility</th>
                        <th className="px-5">Requested By</th>
                        <th className="px-5">Date</th>
                        <th className="px-5">Purpose</th>
                        <th className="px-5">{t.status}</th>
                        <th className="px-5 text-right">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {facilityBookings.map((booking) => (
                        <tr key={booking.booking_id}>
                          <td className="px-5 text-sm font-medium text-slate-900 dark:text-white">
                            {booking.facility_name}
                            {booking.facility_type && <span className="block text-[11px] text-slate-400">{booking.facility_type}</span>}
                          </td>
                          <td className="px-5 text-xs text-slate-500 dark:text-slate-400">{booking.booked_by_name}</td>
                          <td className="px-5 text-xs text-slate-500 dark:text-slate-400">{new Date(booking.booking_date).toLocaleDateString()}</td>
                          <td className="px-5 text-xs text-slate-500 dark:text-slate-400 max-w-xs truncate">{booking.purpose}</td>
                          <td className="px-5">
                            <StatusBadge status={booking.status} />
                          </td>
                          <td className="px-5 text-right">
                            {booking.status === "PENDING" && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleFacilityDecision(booking.booking_id, true)}
                                  disabled={processingKey === `fac-${booking.booking_id}`}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  {t.approve}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleFacilityDecision(booking.booking_id, false)}
                                  disabled={processingKey === `fac-${booking.booking_id}`}
                                  className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Set Yearly Budget Modal */}
      {showBudgetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Set Yearly School Budget</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Insert total allocated school budget and optional category breakdown.
            </p>

            {budgetError && (
              <div className="mt-3 rounded-lg bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {budgetError}
              </div>
            )}

            <form onSubmit={handleSaveYearlyBudget} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Budget Title</label>
                <input
                  type="text"
                  required
                  value={budgetForm.budget_name}
                  onChange={(e) => setBudgetForm({ ...budgetForm, budget_name: e.target.value })}
                  onBlur={() => handleBudgetFieldBlur("budget_name")}
                  className={`w-full rounded-lg border px-3 py-2 text-sm ${budgetFieldErrors.budget_name ? "border-rose-400" : "border-slate-300 dark:border-slate-600"}`}
                />
                {budgetFieldErrors.budget_name && <p className="mt-1 text-xs text-rose-600">{budgetFieldErrors.budget_name}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Academic Year *</label>
                  <input
                    type="text"
                    required
                    placeholder="2025-2026"
                    value={budgetForm.academic_year}
                    onChange={(e) => setBudgetForm({ ...budgetForm, academic_year: e.target.value })}
                    onBlur={() => handleBudgetFieldBlur("academic_year")}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${budgetFieldErrors.academic_year ? "border-rose-400" : "border-slate-300 dark:border-slate-600"}`}
                  />
                  {budgetFieldErrors.academic_year && <p className="mt-1 text-xs text-rose-600">{budgetFieldErrors.academic_year}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Total Budget (ETB) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    placeholder="e.g. 2500000"
                    value={budgetForm.total_amount}
                    onChange={(e) => setBudgetForm({ ...budgetForm, total_amount: e.target.value })}
                    onBlur={() => handleBudgetFieldBlur("total_amount")}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${budgetFieldErrors.total_amount ? "border-rose-400" : "border-slate-300 dark:border-slate-600"}`}
                  />
                  {budgetFieldErrors.total_amount && <p className="mt-1 text-xs text-rose-600">{budgetFieldErrors.total_amount}</p>}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Category Allocations (Optional)</label>
                  <button
                    type="button"
                    onClick={() => setBudgetCategoryRows((prev) => [...prev, { category: "EQUIPMENT", allocated_amount: "" }])}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                  >
                    + Add Category
                  </button>
                </div>
                <div className="space-y-2">
                  {budgetCategoryRows.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <select
                        value={row.category}
                        onChange={(e) =>
                          setBudgetCategoryRows((prev) => prev.map((r, i) => (i === idx ? { ...r, category: e.target.value } : r)))
                        }
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-2 text-xs"
                      >
                        {BUDGET_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        placeholder="Amount ETB"
                        value={row.allocated_amount}
                        onChange={(e) =>
                          setBudgetCategoryRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, allocated_amount: e.target.value } : r))
                          )
                        }
                        className="w-36 rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-2 text-xs"
                      />
                      {budgetCategoryRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setBudgetCategoryRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-xs text-rose-600 px-1.5"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setShowBudgetModal(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingBudget}
                  className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {savingBudget ? "Saving..." : "Save Yearly Budget"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Flag / Reject Budget Allocation Modal */}
      {rejectingAllocation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Flag / Reject {rejectingAllocation.category} Allocation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Provide the discrepancy or reason detected for this Finance Officer allocation ({formatCurrency(rejectingAllocation.allocated_amount)}).
            </p>
            <textarea
              rows={3}
              value={rejectionNote}
              onChange={(e) => setRejectionNote(e.target.value)}
              placeholder="e.g. Allocation exceeds quarterly threshold; revise breakdown."
              className="mt-3 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => setRejectingAllocation(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={rejectionNote.trim().length < 3 || processingKey === `alloc-${rejectingAllocation.allocation_id}`}
                onClick={() => handleAllocationDecision(rejectingAllocation, false, rejectionNote.trim())}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Confirm Flag / Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Purchase Request Decision Modal */}
      {purchaseDecision && (() => {
        const fmT = financeModuleTranslations[language === "am" ? "am" : "en"];
        const pr = purchaseDecision.request;
        const isApprove = purchaseDecision.decision === "APPROVED";
        const accent = isApprove
          ? { ring: "border-emerald-200 dark:border-emerald-800", icon: "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400", btn: "bg-emerald-600 hover:bg-emerald-700" }
          : { ring: "border-rose-200 dark:border-rose-800", icon: "bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400", btn: "bg-rose-600 hover:bg-rose-700" };
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className={`w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border ${accent.ring}`}>
              <div className="flex items-start gap-3">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${accent.icon}`}>
                  {isApprove ? (
                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  ) : (
                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {isApprove ? `${fmT.approve} ${fmT.purchaseRequests}?` : `${fmT.reject} ${fmT.purchaseRequests}?`}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {pr.request_number} · {pr.item_name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPurchaseDecision(null)}
                  className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-700/50 p-4 text-sm">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400">{fmT.totalCost || "Total Cost"}</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{formatCurrency(pr.total_cost)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400">{fmT.quantity || "Quantity"}</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{pr.quantity} × {formatCurrency(pr.unit_cost)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400">{fmT.category || "Category"}</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{pr.category || "—"}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400">{fmT.requester}</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {pr.requester?.full_name || pr.requested_by_name || "—"}
                    {pr.department_name ? <span className="block text-[10px] font-normal text-slate-400">{pr.department_name}</span> : null}
                  </p>
                </div>
              </div>

              {pr.justification && (
                <div className="mt-3">
                  <p className="text-[11px] uppercase tracking-wide text-slate-400 mb-1">{fmT.justification || "Justification"}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-700/50 rounded-lg px-3 py-2">{pr.justification}</p>
                </div>
              )}

              <div className="mt-4">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {fmT.reviewComments}{!isApprove && " *"}
                </label>
                <textarea
                  rows={3}
                  value={decisionComments}
                  onChange={(e) => setDecisionComments(e.target.value)}
                  placeholder={isApprove ? (fmT.optionalComments || "Optional comments...") : (fmT.rejectionReasonPlaceholder || "Reason for rejection (required)...")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-700 dark:text-white"
                />
              </div>

              <div className="mt-5 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPurchaseDecision(null)}
                  disabled={isDeciding}
                  className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition disabled:opacity-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={confirmPurchaseDecision}
                  disabled={isDeciding || (!isApprove && decisionComments.trim().length < 3)}
                  className={`rounded-xl px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-50 disabled:cursor-not-allowed ${accent.btn}`}
                >
                  {isDeciding ? "..." : isApprove ? fmT.approve : fmT.reject}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
