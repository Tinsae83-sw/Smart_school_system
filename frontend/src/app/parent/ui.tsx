"use client";

import Link from "next/link";
import { ReactNode } from "react";
import { CircleAlert, Inbox, RotateCw, UserPlus } from "lucide-react";
import { useParent } from "./ParentContext";
import { useParentText } from "./useParentData";

export type Child = {
  student_id: number;
  full_name: string;
  student_number?: string;
  class_name?: string;
  school_name?: string | null;
};

export type Tone = "good" | "warning" | "bad" | "info" | "neutral";

const TONES: Record<Tone, string> = {
  good: "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  warning: "bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  bad: "bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800",
  info: "bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
  neutral: "bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600",
};

export function toneForPercent(percent: number | null | undefined): Tone {
  if (percent == null) return "neutral";
  if (percent >= 80) return "good";
  if (percent >= 65) return "warning";
  return "bad";
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function PageHeader({ title, child, action }: { title: string; child?: Child; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h1>
        {child && (
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {child.full_name}
            {child.class_name && <> &middot; {child.class_name}</>}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

/** One number with its label; "—" when there is no data yet. Links to the page behind it. */
export function StatCard({ label, value, hint, icon, href }: {
  label: string;
  value: string | number | null | undefined;
  hint?: ReactNode;
  icon?: ReactNode;
  href?: string;
}) {
  const content = (
    <div className="flex items-start gap-3">
      {icon && (
        <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 flex items-center justify-center flex-shrink-0">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
        <p className={`${String(value ?? "").length > 8 ? "text-lg leading-snug" : "text-2xl"} font-bold text-slate-900 dark:text-white mt-0.5`}>{value ?? "—"}</p>
        {hint && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{hint}</p>}
      </div>
    </div>
  );
  if (!href) return <Card className="p-4 sm:p-5">{content}</Card>;
  return (
    <Link
      href={href}
      className="block bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-4 sm:p-5 transition hover:border-orange-300 dark:hover:border-orange-700 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
    >
      {content}
    </Link>
  );
}

export function Tabs<T extends string>({ label, tabs, active, onChange }: {
  label: string;
  tabs: { key: T; label: string }[];
  active: T;
  onChange: (key: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          aria-pressed={active === tab.key}
          onClick={() => onChange(tab.key)}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
            active === tab.key
              ? "bg-orange-600 text-white"
              : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/** Horizontal bar from 0 to 100 with its value written next to it. */
export function PercentBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div className="flex items-center gap-3" role="img" aria-label={`${label}: ${percent}%`}>
      <div className="flex-1 h-2.5 rounded-r-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
        <div className="h-full rounded-r-full bg-orange-500" style={{ width: `${percent}%` }} />
      </div>
      <span className="w-11 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{percent}%</span>
    </div>
  );
}

export function PageSkeleton() {
  const t = useParentText();
  const block = "rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse";
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">{t.common.loading}</span>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((item) => <div key={item} className={`h-24 ${block}`} />)}
      </div>
      <div className={`h-64 ${block}`} />
    </div>
  );
}

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const t = useParentText();
  return (
    <div role="alert" className="bg-white dark:bg-slate-800 rounded-2xl border border-red-200 dark:border-red-800 shadow-sm p-8 text-center">
      <CircleAlert aria-hidden className="w-10 h-10 mx-auto text-red-500 dark:text-red-400" />
      <p className="mt-3 font-semibold text-slate-900 dark:text-white">{t.common.loadFailed}</p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.common.loadFailedHint}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-800"
      >
        <RotateCw aria-hidden className="w-4 h-4" />
        {t.common.retry}
      </button>
    </div>
  );
}

export function EmptyState({ message, icon }: { message: string; icon?: ReactNode }) {
  return (
    <Card className="p-8 text-center">
      <div className="flex justify-center text-slate-300 dark:text-slate-600">{icon ?? <Inbox aria-hidden className="w-10 h-10" />}</div>
      <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{message}</p>
    </Card>
  );
}

/**
 * Renders a page for the selected child. Until the list of children is known it
 * shows a placeholder, and it starts the page afresh when another child is picked.
 */
export function ForSelectedChild({ page: Page }: { page: (props: { child: Child }) => ReactNode }) {
  const { selectedChild, childrenStatus, reloadChildren } = useParent();
  const t = useParentText();

  if (selectedChild) return <Page key={selectedChild.student_id} child={selectedChild} />;
  if (childrenStatus === "loading") return <PageSkeleton />;
  if (childrenStatus === "failed") return <LoadFailed onRetry={reloadChildren} />;
  return (
    <Card className="p-10 text-center">
      <UserPlus aria-hidden className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600" />
      <p className="mt-4 font-semibold text-slate-900 dark:text-white">{t.dashboard.noChildSelected}</p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.dashboard.linkChild}</p>
      <Link
        href="/parent/child-association"
        className="mt-5 inline-flex rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition"
      >
        {t.common.associationTitle}
      </Link>
    </Card>
  );
}
