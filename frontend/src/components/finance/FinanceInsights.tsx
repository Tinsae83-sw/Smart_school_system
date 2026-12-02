"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { FinanceCashFlowPoint } from "./types";
import { formatFinanceCurrency } from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

const DONUT_COLORS = ["#0F5257", "#D96B43", "#F4B942", "#1B2A4A", "#0ea5e9", "#8b5cf6", "#14b8a6", "#ef4444"];

type Props = {
  cashFlowData: FinanceCashFlowPoint[];
  incomeBySourceData: { name: string; value: number }[];
  expendituresByCategory: { name: string; value: number }[];
};

export function FinanceInsights({ cashFlowData, incomeBySourceData, expendituresByCategory }: Props) {
  const { language, t } = useFinanceTranslations();

  const currencyFormatter = (value: unknown) => formatFinanceCurrency(Number(value), language);

  return (
    <section aria-label={t.insights} className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.insights}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.financialOverview}</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
          <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">{t.cashFlow}</h3>
          {cashFlowData.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={cashFlowData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f97316" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#f97316" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={currencyFormatter} width={70} />
                <Tooltip formatter={currencyFormatter} />
                <Legend />
                <Area type="monotone" dataKey="income" name={t.income} stroke="#10b981" fill="url(#incomeFill)" strokeWidth={2} />
                <Area type="monotone" dataKey="expenditure" name={t.expenditures} stroke="#f97316" fill="url(#expenseFill)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-[260px] items-center justify-center text-sm text-slate-400">{t.noTransactions}</div>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
          <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">{t.incomeBySource}</h3>
          {incomeBySourceData.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={incomeBySourceData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={2}
                >
                  {incomeBySourceData.map((_, index) => (
                    <Cell key={`income-${index}`} fill={DONUT_COLORS[index % DONUT_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={currencyFormatter} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-[260px] items-center justify-center text-sm text-slate-400">{t.noReportData}</div>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
          <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">{t.expendituresByCategory}</h3>
          {expendituresByCategory.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={expendituresByCategory}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={2}
                >
                  {expendituresByCategory.map((_, index) => (
                    <Cell key={`expense-${index}`} fill={DONUT_COLORS[(index + 3) % DONUT_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={currencyFormatter} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-[260px] items-center justify-center text-sm text-slate-400">{t.noReportData}</div>
          )}
        </article>
      </div>
    </section>
  );
}
