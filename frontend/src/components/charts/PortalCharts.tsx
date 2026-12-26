"use client";

import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

export const CHART_PALETTE = {
  teal: "#0F5257",
  navy: "#1B2A4A",
  gold: "#F4B942",
  softTeal: "#9fc4c6",
  mutedSlate: "#9AA4B8",
} as const;

export const CHART_COLORS: readonly string[] = [
  CHART_PALETTE.teal,
  CHART_PALETTE.navy,
  CHART_PALETTE.gold,
  CHART_PALETTE.softTeal,
  CHART_PALETTE.mutedSlate,
];

interface ChartCardProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className = "",
}: ChartCardProps) {
  return (
    <div
      className={`rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700 ${className}`}
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </div>
  );
}

const tooltipStyle: React.CSSProperties = {
  backgroundColor: "var(--color-surface, #ffffff)",
  border: "1px solid var(--color-border, #e3e7ee)",
  borderRadius: "0.75rem",
  fontSize: "12px",
  color: "var(--color-text, #1b2a4a)",
  boxShadow: "0 8px 24px rgb(27 42 74 / 10%)",
};

export interface BarSeriesItem {
  key: string;
  label: string;
  color?: string;
}

interface PortalBarChartProps {
  title: string;
  subtitle?: string;
  data: Record<string, string | number>[];
  xKey: string;
  series: BarSeriesItem[];
  height?: number;
  emptyMessage?: string;
  layout?: "horizontal" | "vertical";
  action?: React.ReactNode;
}

export function PortalBarChart({
  title,
  subtitle,
  data,
  xKey,
  series,
  height = 240,
  emptyMessage = "No data available yet.",
  layout = "horizontal",
  action,
}: PortalBarChartProps) {
  return (
    <ChartCard title={title} subtitle={subtitle} action={action}>
      {data.length === 0 ? (
        <div
          className="flex items-center justify-center text-sm text-slate-400 dark:text-slate-500"
          style={{ height }}
        >
          {emptyMessage}
        </div>
      ) : (
        <div style={{ width: "100%", height }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout={layout}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#9AA4B8"
                strokeOpacity={0.22}
                vertical={layout === "vertical"}
                horizontal={layout === "horizontal"}
              />
              {layout === "horizontal" ? (
                <>
                  <XAxis
                    dataKey={xKey}
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                </>
              ) : (
                <>
                  <XAxis
                    type="number"
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey={xKey}
                    width={96}
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                </>
              )}
              <Tooltip contentStyle={tooltipStyle} />
              {series.length > 1 && (
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              )}
              {series.map((s, idx) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color || CHART_COLORS[idx % CHART_COLORS.length]}
                  radius={layout === "horizontal" ? [6, 6, 0, 0] : [0, 6, 6, 0]}
                  maxBarSize={38}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

interface PortalTrendChartProps {
  title: string;
  subtitle?: string;
  data: Record<string, string | number>[];
  xKey: string;
  series: BarSeriesItem[];
  height?: number;
  area?: boolean;
  emptyMessage?: string;
  action?: React.ReactNode;
}

export function PortalTrendChart({
  title,
  subtitle,
  data,
  xKey,
  series,
  height = 240,
  area = true,
  emptyMessage = "No trend data available yet.",
  action,
}: PortalTrendChartProps) {
  return (
    <ChartCard title={title} subtitle={subtitle} action={action}>
      {data.length === 0 ? (
        <div
          className="flex items-center justify-center text-sm text-slate-400 dark:text-slate-500"
          style={{ height }}
        >
          {emptyMessage}
        </div>
      ) : (
        <div style={{ width: "100%", height }}>
          <ResponsiveContainer width="100%" height="100%">
            {area ? (
              <AreaChart
                data={data}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  {series.map((s, idx) => {
                    const color =
                      s.color || CHART_COLORS[idx % CHART_COLORS.length];
                    return (
                      <linearGradient
                        key={s.key}
                        id={`grad-${s.key}`}
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="5%" stopColor={color} stopOpacity={0.28} />
                        <stop offset="95%" stopColor={color} stopOpacity={0.02} />
                      </linearGradient>
                    );
                  })}
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#9AA4B8"
                  strokeOpacity={0.22}
                  vertical={false}
                />
                <XAxis
                  dataKey={xKey}
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                {series.length > 1 && (
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                )}
                {series.map((s, idx) => {
                  const color =
                    s.color || CHART_COLORS[idx % CHART_COLORS.length];
                  return (
                    <Area
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.label}
                      stroke={color}
                      strokeWidth={2}
                      fill={`url(#grad-${s.key})`}
                    />
                  );
                })}
              </AreaChart>
            ) : (
              <LineChart
                data={data}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#9AA4B8"
                  strokeOpacity={0.22}
                  vertical={false}
                />
                <XAxis
                  dataKey={xKey}
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                {series.length > 1 && (
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                )}
                {series.map((s, idx) => (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={s.color || CHART_COLORS[idx % CHART_COLORS.length]}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export interface DonutSlice {
  name: string;
  value: number;
  color?: string;
}

interface PortalDonutChartProps {
  title: string;
  subtitle?: string;
  data: DonutSlice[];
  height?: number;
  centerLabel?: string;
  emptyMessage?: string;
  action?: React.ReactNode;
}

export function PortalDonutChart({
  title,
  subtitle,
  data,
  height = 240,
  centerLabel,
  emptyMessage = "No breakdown data available.",
  action,
}: PortalDonutChartProps) {
  const nonZero = data.filter((d) => d.value > 0);
  const total = nonZero.reduce((sum, d) => sum + d.value, 0);

  return (
    <ChartCard title={title} subtitle={subtitle} action={action}>
      {nonZero.length === 0 ? (
        <div
          className="flex items-center justify-center text-sm text-slate-400 dark:text-slate-500"
          style={{ height }}
        >
          {emptyMessage}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] items-center gap-4">
          <div className="relative" style={{ width: "100%", height }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={nonZero}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius="58%"
                  outerRadius="82%"
                  paddingAngle={2}
                  strokeWidth={0}
                >
                  {nonZero.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={entry.color || CHART_COLORS[idx % CHART_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {total.toLocaleString()}
              </span>
              {centerLabel && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {centerLabel}
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2.5 sm:min-w-[140px]">
            {nonZero.map((entry, idx) => {
              const color =
                entry.color || CHART_COLORS[idx % CHART_COLORS.length];
              const pct = total > 0 ? Math.round((entry.value / total) * 100) : 0;
              return (
                <div
                  key={entry.name}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="truncate text-slate-600 dark:text-slate-300">
                      {entry.name}
                    </span>
                  </div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {entry.value.toLocaleString()}{" "}
                    <span className="font-normal text-slate-400">({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </ChartCard>
  );
}

interface PortalProgressBarProps {
  label: string;
  value: number;
  max?: number;
  valueLabel?: string;
  colorClass?: string;
}

export function PortalProgressBar({
  label,
  value,
  max = 100,
  valueLabel,
  colorClass = "bg-teal-600",
}: PortalProgressBarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {label}
        </span>
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {valueLabel ?? `${Math.round(pct)}%`}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
        <div
          className={`h-full rounded-full transition-all duration-300 ${colorClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
