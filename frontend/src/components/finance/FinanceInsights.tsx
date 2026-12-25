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

const DONUT_COLORS = ["#0F5257", "#D96B43", "#F4B942", "#1B2A4A", "#7FB5B8", "#E8A87C", "#B98A2F", "#5B7BA8"];

type Props = {
  cashFlowData: FinanceCashFlowPoint[];
  incomeBySourceData: { name: string; value: number }[];
  expendituresByCategory: { name: string; value: number }[];
};

const cardCls =
  "rounded-[1.75rem] border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(27,42,74,0.05),0_8px_24px_-12px_rgba(27,42,74,0.15)] dark:border-slate-700/80 dark:bg-slate-800/90";

export function FinanceInsights({ cashFlowData, incomeBySourceData, expendituresByCategory }: Props) {
  const { language, t } = useFinanceTranslations();

  const currencyFormatter = (value: unknown) => formatFinanceCurrency(Number(value), language);

  return (
    <section aria-label={t.insights} className="space-y-4">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{t.insights}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.financialOverview}</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <article className={cardCls}>
          <div className="mb-5 flex items-center gap-3">
            <span className="h-8 w-1.5 rounded-full bg-gradient-to-b from-[#0F5257] to-[#F4B942]" />
            <h3 className="text-base font-bold text-[#1B2A4A] dark:text-white">{t.cashFlow}</h3>
          </div>
          {cashFlowData.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={cashFlowData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0F5257" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#0F5257" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D96B43" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#D96B43" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200/70 dark:stroke-slate-700" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={currencyFormatter} width={70} />
                <Tooltip formatter={currencyFormatter} />
                <Legend />
                <Area type="monotone" dataKey="income" name={t.income} stroke="#0F5257" fill="url(#incomeFill)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="expenditure" name={t.expenditures} stroke="#D96B43" fill="url(#expenseFill)" strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-[260px] items-center justify-center text-sm text-slate-400">{t.noTransactions}</div>
          )}
        </article>

        <article className={cardCls}>
          <div className="mb-5 flex items-center gap-3">
            <span className="h-8 w-1.5 rounded-full bg-gradient-to-b from-[#F4B942] to-[#D96B43]" />
            <h3 className="text-base font-bold text-[#1B2A4A] dark:text-white">{t.incomeBySource}</h3>
          </div>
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
                  paddingAngle={3}
                  strokeWidth={0}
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

        <article className={cardCls}>
          <div className="mb-5 flex items-center gap-3">
            <span className="h-8 w-1.5 rounded-full bg-gradient-to-b from-[#1B2A4A] to-[#D96B43]" />
            <h3 className="text-base font-bold text-[#1B2A4A] dark:text-white">{t.expendituresByCategory}</h3>
          </div>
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
                  paddingAngle={3}
                  strokeWidth={0}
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
