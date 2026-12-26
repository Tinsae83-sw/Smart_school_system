"use client";

import { useEffect, useState } from "react";
import { PTSA_API_BASE as API_BASE } from "@/lib/api";
import { getAuthenticatedRole, getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

function ptsaFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const role = getAuthenticatedRole();
  const token = role ? getToken(role) : null;
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    (headers as Record<string, string>).Authorization = `Bearer ${token}`;
  }
  return fetch(`${API_BASE}${endpoint}`, { ...options, headers });
}

type BudgetSummary = {
  fiscal_year: string;
  total_income: number;
  total_expenditure: number;
  balance: number;
};

type ExpenditureBreakdown = {
  category: string;
  amount: number;
  percentage: number;
};

type Budget = {
  budget_id: number;
  budget_name: string;
  academic_year: string;
  total_amount: number;
  allocated_amount: number;
  spent_amount: number;
  remaining_amount: number;
  status: string;
};

type IncomeTransaction = {
  income_id: number;
  income_source: string;
  amount: number;
  description: string;
  income_date: string;
  reference: string | null;
};

type Expenditure = {
  expenditure_id: number;
  category: string;
  description: string;
  amount: number;
  expenditure_date: string;
  status: string;
  budget_name: string | null;
  academic_year: string | null;
};

type PTSAFund = {
  fund_id: number;
  fund_name: string;
  total_contributions: number;
  total_used: number;
  remaining_balance: number;
  description: string;
};

type FundTransaction = {
  transaction_id: number;
  transaction_type: string;
  amount: number;
  description: string;
  transaction_date: string;
  created_by: string | null;
};

type ProcurementReport = {
  procurement_id: number;
  request_number: string;
  item_name: string;
  quantity: number;
  category: string;
  amount: number;
  purchase_date: string;
  vendor: string;
  status: string;
};

type BudgetAdvisory = {
  advisory_id: number;
  recommendation: string;
  priority: string;
  status: string;
  submitted_at: string;
  submitted_by: string | null;
};

type FinancialOverview = {
  fiscal_year: string;
  budget_summary: BudgetSummary;
  budgets: Budget[];
  income_transactions: IncomeTransaction[];
  expenditures: Expenditure[];
  expenditure_breakdown: ExpenditureBreakdown[];
  ptsa_funds: PTSAFund[];
  fund_transactions: FundTransaction[];
  procurement_reports: ProcurementReport[];
  budget_advisories: BudgetAdvisory[];
};

function statusBadge(status: string) {
  const normalized = (status || "").toUpperCase();
  const map: Record<string, string> = {
    ACTIVE: "bg-emerald-50 text-emerald-700",
    APPROVED: "bg-emerald-50 text-emerald-700",
    RECEIVED: "bg-emerald-50 text-emerald-700",
    COMPLETED: "bg-emerald-50 text-emerald-700",
    ORDERED: "bg-teal-50 text-teal-700",
    PENDING: "bg-amber-50 text-amber-700",
    CONTRIBUTION: "bg-emerald-50 text-emerald-700",
    EXPENSE: "bg-rose-50 text-rose-700",
    TRANSFER: "bg-teal-50 text-teal-700",
    CLOSED: "bg-slate-100 text-slate-600",
    REJECTED: "bg-rose-50 text-rose-700",
    REVIEWED: "bg-teal-50 text-teal-700",
    ACCEPTED: "bg-emerald-50 text-emerald-700",
  };
  return map[normalized] || "bg-slate-100 text-slate-600";
}

function sourceLabel(source: string) {
  return source.replace(/_/g, " ");
}

function translateStatus(status: string, t: (typeof ptsaTranslations)["en"]): string {
  const map: Record<string, keyof typeof ptsaTranslations.en> = {
    ACTIVE: "statusActive",
    APPROVED: "statusApproved",
    PENDING: "statusPending",
    COMPLETED: "statusCompleted",
    RECEIVED: "statusReceived",
    ORDERED: "statusOrdered",
    CLOSED: "statusClosed",
    REJECTED: "statusRejectedStatus",
    REVIEWED: "statusReviewedStatus",
    ACCEPTED: "statusAccepted",
    CONTRIBUTION: "statusContribution",
    EXPENSE: "statusExpense",
    TRANSFER: "statusTransfer",
    IN_PROGRESS: "statusInProgress",
  };
  const key = map[(status || "").toUpperCase()];
  return key ? t[key] : status;
}

export default function FinancialOversightPage() {
  const { language } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";
  const [data, setData] = useState<FinancialOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAdvisoryForm, setShowAdvisoryForm] = useState(false);
  const [advisoryText, setAdvisoryText] = useState("");
  const [advisoryError, setAdvisoryError] = useState("");

  useEffect(() => {
    loadFinancialData();
  }, []);

  async function loadFinancialData() {
    setLoading(true);
    try {
      const res = await ptsaFetch("/financial/overview");
      if (res.ok) {
        setData(await res.json());
      } else {
        console.error("Failed to load financial overview:", res.status);
      }
    } catch (error) {
      console.error("Error loading financial data:", error);
    } finally {
      setLoading(false);
    }
  }

  async function submitAdvisory() {
    const rules: ValidationRules = {
      advisory: [v.required("Advisory"), v.maxLength(2000, "Advisory")],
    };
    const { isValid, errors } = validateForm({ advisory: advisoryText }, rules);
    if (!isValid) {
      setAdvisoryError(errors.advisory ?? "");
      return;
    }
    setAdvisoryError("");

    try {
      const res = await ptsaFetch("/financial/budget-advisory", {
        method: "POST",
        body: JSON.stringify({ advisory: advisoryText }),
      });
      if (!res.ok) {
        toast.error(t.advisoryFail);
        return;
      }
      setAdvisoryText("");
      setAdvisoryError("");
      setShowAdvisoryForm(false);
      toast.success(t.advisorySuccess);
      loadFinancialData();
    } catch (error) {
      console.error("Error submitting advisory:", error);
      toast.error(t.advisoryFail);
    }
  }

  const summary = data?.budget_summary;
  const totalIncomeTx = data?.income_transactions.reduce((s, t) => s + t.amount, 0) ?? 0;
  const totalExpenditureTx = data?.expenditures.reduce((s, e) => s + e.amount, 0) ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t.finTitle}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {t.finSubtitleLong}{summary ? ` • FY ${summary.fiscal_year}` : ""}
          </p>
        </div>
        <button
          onClick={() => setShowAdvisoryForm(true)}
          className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
        >
          {t.submitBudgetAdvisory}
        </button>
      </div>

      {showAdvisoryForm && (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-900 mb-4">{t.submitBudgetAdvisory}</h2>
          <textarea
            value={advisoryText}
            onChange={(e) => {
              setAdvisoryText(e.target.value);
              if (advisoryError) setAdvisoryError("");
            }}
            placeholder={t.advisoryPlaceholder}
            className={`w-full rounded-xl border p-4 text-sm text-slate-900 focus:ring-2 focus:ring-teal-200 outline-none resize-none ${advisoryError ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-teal-500"}`}
            rows={4}
          />
          {advisoryError && <p className="mt-1 text-xs text-red-600">{advisoryError}</p>}
          <div className="flex gap-2 mt-4">
            <button
              onClick={submitAdvisory}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
            >
              {t.submitAdvisory}
            </button>
            <button
              onClick={() => setShowAdvisoryForm(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500">{t.loadingFinancial}</div>
        </div>
      ) : !data ? (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 text-center text-sm text-slate-500">
          {t.finLoadError}
        </div>
      ) : (
        <>
          {/* Budget Summary */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200">
              <p className="text-sm font-medium text-slate-500 uppercase tracking-wider">{t.totalIncome}</p>
              <p className="text-3xl font-bold text-emerald-600 mt-2">
                ETB {summary?.total_income.toLocaleString() ?? "0"}
              </p>
              <p className="text-xs text-slate-400 mt-1">{summary?.fiscal_year}</p>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200">
              <p className="text-sm font-medium text-slate-500 uppercase tracking-wider">{t.totalExpenditure}</p>
              <p className="text-3xl font-bold text-amber-600 mt-2">
                ETB {summary?.total_expenditure.toLocaleString() ?? "0"}
              </p>
              <p className="text-xs text-slate-400 mt-1">{summary?.fiscal_year}</p>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200">
              <p className="text-sm font-medium text-slate-500 uppercase tracking-wider">{t.balance}</p>
              <p className="text-3xl font-bold text-teal-600 mt-2">
                ETB {summary?.balance.toLocaleString() ?? "0"}
              </p>
              <p className="text-xs text-slate-400 mt-1">{summary?.fiscal_year}</p>
            </div>
          </div>

          {/* Budgets */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.budgetsTitle}</h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.budgetCol}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.academicYear}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.totalCol}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.allocated}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.spent}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.remainingLabel}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.statusCol}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.budgets.map((b) => (
                    <tr key={b.budget_id} className="border-b border-slate-100">
                      <td className="py-3 px-4 text-sm font-medium text-slate-900">{b.budget_name}</td>
                      <td className="py-3 px-4 text-sm text-slate-600">{b.academic_year}</td>
                      <td className="py-3 px-4 text-sm text-slate-900">ETB {b.total_amount.toLocaleString()}</td>
                      <td className="py-3 px-4 text-sm text-slate-600">ETB {b.allocated_amount.toLocaleString()}</td>
                      <td className="py-3 px-4 text-sm text-amber-600 font-medium">ETB {b.spent_amount.toLocaleString()}</td>
                      <td className="py-3 px-4 text-sm text-teal-600 font-medium">ETB {b.remaining_amount.toLocaleString()}</td>
                      <td className="py-3 px-4">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge(b.status)}`}>
                          {translateStatus(b.status, t)}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {data.budgets.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 px-4 text-center text-sm text-slate-400">
                        {t.noBudgets}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Income Transactions */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">{t.incomeTransactions}</h2>
              <span className="text-sm font-semibold text-emerald-600">
                {t.totalRecent}: ETB {totalIncomeTx.toLocaleString()}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.dateLabel}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.sourceCol}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.description}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.referenceCol}</th>
                    <th className="text-right py-3 px-4 text-sm font-semibold text-slate-900">{t.amountCol}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.income_transactions.map((t) => (
                    <tr key={t.income_id} className="border-b border-slate-100">
                      <td className="py-3 px-4 text-sm text-slate-600 whitespace-nowrap">
                        {new Date(t.income_date).toLocaleDateString(dateLocale)}
                      </td>
                      <td className="py-3 px-4 text-sm font-medium text-slate-900">{sourceLabel(t.income_source)}</td>
                      <td className="py-3 px-4 text-sm text-slate-600">{t.description}</td>
                      <td className="py-3 px-4 text-sm text-slate-400">{t.reference || "—"}</td>
                      <td className="py-3 px-4 text-sm font-semibold text-emerald-600 text-right whitespace-nowrap">
                        ETB {t.amount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  {data.income_transactions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 px-4 text-center text-sm text-slate-400">
                        {t.noIncome}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Expenditures */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">{t.expendituresTitle}</h2>
              <span className="text-sm font-semibold text-amber-600">
                {t.totalRecent}: ETB {totalExpenditureTx.toLocaleString()}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.dateLabel}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.categoryCol}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.description}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.budgetCol}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.statusCol}</th>
                    <th className="text-right py-3 px-4 text-sm font-semibold text-slate-900">{t.amountCol}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.expenditures.map((e) => (
                    <tr key={e.expenditure_id} className="border-b border-slate-100">
                      <td className="py-3 px-4 text-sm text-slate-600 whitespace-nowrap">
                        {new Date(e.expenditure_date).toLocaleDateString(dateLocale)}
                      </td>
                      <td className="py-3 px-4 text-sm font-medium text-slate-900">{sourceLabel(e.category)}</td>
                      <td className="py-3 px-4 text-sm text-slate-600">{e.description}</td>
                      <td className="py-3 px-4 text-sm text-slate-500">{e.budget_name || "—"}</td>
                      <td className="py-3 px-4">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge(e.status)}`}>
                          {translateStatus(e.status, t)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm font-semibold text-amber-600 text-right whitespace-nowrap">
                        ETB {e.amount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  {data.expenditures.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 px-4 text-center text-sm text-slate-400">
                        {t.noExpenditures}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Expenditure Breakdown */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.expenditureBreakdown}</h2>
            <div className="space-y-4">
              {data.expenditure_breakdown.map((item) => (
                <div key={item.category} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-900">{sourceLabel(item.category)}</span>
                    <span className="text-sm text-slate-600">ETB {item.amount.toLocaleString()}</span>
                  </div>
                  <div className="h-6 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-teal-400 to-teal-600 rounded-full flex items-center justify-end pr-2 transition-all"
                      style={{ width: `${Math.min(item.percentage ?? 0, 100)}%` }}
                    >
                      <span className="text-xs font-bold text-white">{item.percentage?.toFixed(1) ?? t.na}%</span>
                    </div>
                  </div>
                </div>
              ))}
              {data.expenditure_breakdown.length === 0 && (
                <p className="text-sm text-slate-400">{t.noExpenditureData}</p>
              )}
            </div>
          </div>

          {/* PTSA Fund Management */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.ptsaFundManagement}</h2>
            <div className="overflow-x-auto mb-6">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.fundName}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.description}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.totalContributions}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.usedLabel}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.remainingLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.ptsa_funds.map((fund) => (
                    <tr key={fund.fund_id} className="border-b border-slate-100">
                      <td className="py-3 px-4 text-sm font-medium text-slate-900">{fund.fund_name}</td>
                      <td className="py-3 px-4 text-sm text-slate-600">{fund.description}</td>
                      <td className="py-3 px-4 text-sm text-emerald-600 font-medium">ETB {fund.total_contributions.toLocaleString()}</td>
                      <td className="py-3 px-4 text-sm text-amber-600 font-medium">ETB {fund.total_used.toLocaleString()}</td>
                      <td className="py-3 px-4 text-sm text-teal-600 font-medium">ETB {fund.remaining_balance.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="text-sm font-semibold text-slate-900 mb-3">{t.fundTransactions}</h3>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.dateLabel}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.typeCol}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.description}</th>
                    <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">{t.byCol}</th>
                    <th className="text-right py-3 px-4 text-sm font-semibold text-slate-900">{t.amountCol}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.fund_transactions.map((ft) => (
                    <tr key={ft.transaction_id} className="border-b border-slate-100">
                      <td className="py-3 px-4 text-sm text-slate-600 whitespace-nowrap">
                        {new Date(ft.transaction_date).toLocaleDateString(dateLocale)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge(ft.transaction_type)}`}>
                          {translateStatus(ft.transaction_type, t)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm text-slate-600">{ft.description}</td>
                      <td className="py-3 px-4 text-sm text-slate-500">{ft.created_by || "—"}</td>
                      <td className={`py-3 px-4 text-sm font-semibold text-right whitespace-nowrap ${ft.transaction_type === "EXPENSE" ? "text-rose-600" : "text-emerald-600"}`}>
                        {ft.transaction_type === "EXPENSE" ? "-" : "+"}ETB {ft.amount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  {data.fund_transactions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 px-4 text-center text-sm text-slate-400">
                        {t.noFundTransactions}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Procurement Reports */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.majorProcurements}</h2>
            <div className="space-y-3">
              {data.procurement_reports.map((report) => (
                <div key={report.procurement_id} className="rounded-xl border border-slate-200 p-4 hover:border-teal-300 transition">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900 text-sm">{report.item_name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {report.request_number} • {sourceLabel(report.category)} • {t.qtyLabel} {report.quantity} • {report.vendor}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge(report.status)}`}>
                      {report.status === "Completed" ? t.statusCompleted : report.status === "Pending" ? t.statusPending : report.status === "In Progress" ? t.statusInProgress : report.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <p className="text-xs text-slate-400">
                      {new Date(report.purchase_date).toLocaleDateString(dateLocale)}
                    </p>
                    <p className="text-sm font-semibold text-slate-900">ETB {report.amount.toLocaleString()}</p>
                  </div>
                </div>
              ))}
              {data.procurement_reports.length === 0 && (
                <p className="text-sm text-slate-400">{t.noProcurement}</p>
              )}
            </div>
          </div>

          {/* Budget Advisories */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.budgetAdvisories}</h2>
            <div className="space-y-3">
              {data.budget_advisories.map((adv) => (
                <div key={adv.advisory_id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm text-slate-700 flex-1">{adv.recommendation}</p>
                    <div className="flex shrink-0 gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge(adv.priority)}`}>
                        {translateStatus(adv.priority, t)}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge(adv.status)}`}>
                        {translateStatus(adv.status, t)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">
                    {adv.submitted_by || "PTSA"} • {new Date(adv.submitted_at).toLocaleDateString(dateLocale)}
                  </p>
                </div>
              ))}
              {data.budget_advisories.length === 0 && (
                <p className="text-sm text-slate-400">{t.noAdvisories}</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
