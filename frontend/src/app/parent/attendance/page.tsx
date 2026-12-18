"use client";

import { useState } from "react";
import { CalendarX, Check, ChevronLeft, ChevronRight, Clock, FileCheck, X } from "lucide-react";
import { Badge, Card, Child, EmptyState, ForSelectedChild, LoadFailed, PageHeader, PageSkeleton, PercentBar, StatCard, Tabs, Tone } from "../ui";
import { useParentData, useParentDates, useParentText } from "../useParentData";

type Month = { period: string; present: number; absent: number; late: number; excused: number; total: number; percentage: number };
type Day = { attendance_id: number; date: string; status: string; remarks: string };

const RECENT_DAYS = 14;

const STATUS: Record<string, { tone: Tone; icon: typeof Check; cell: string }> = {
  PRESENT: { tone: "good", icon: Check, cell: "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300" },
  LATE: { tone: "warning", icon: Clock, cell: "bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300" },
  ABSENT: { tone: "bad", icon: X, cell: "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300" },
  EXCUSED: { tone: "info", icon: FileCheck, cell: "bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300" },
};

/** Teachers sometimes write "none" instead of leaving the remark empty. */
function remarkOf(text: string | null | undefined) {
  const remark = (text ?? "").trim();
  return remark.toLowerCase() === "none" ? "" : remark;
}

function periodOf(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function shiftPeriod(period: string, months: number) {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 7);
}

export default function AttendancePage() {
  return <ForSelectedChild page={Attendance} />;
}

function Attendance({ child }: { child: Child }) {
  const t = useParentText();
  const a = t.attendance;
  const dates = useParentDates();
  const [view, setView] = useState<"calendar" | "summary">("calendar");
  const base = `/api/parent/children/${child.student_id}/attendance`;
  const summary = useParentData<Month[]>(`${base}/summary`);
  const recent = useParentData<{ attendance: Day[] }>(`${base}/daily?page=1&limit=${RECENT_DAYS}`);

  if (summary.failed) {
    return (
      <div className="space-y-6">
        <PageHeader title={a.title} child={child} />
        <LoadFailed onRetry={summary.reload} />
      </div>
    );
  }
  if (!summary.data) return <PageSkeleton />;

  const total = { present: 0, late: 0, absent: 0, excused: 0, days: 0 };
  for (const month of summary.data) {
    total.present += month.present;
    total.late += month.late;
    total.absent += month.absent;
    total.excused += month.excused;
    total.days += month.total;
  }

  // Date-only strings compare correctly as text
  const since = new Date(Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const unexplained = (recent.data?.attendance ?? []).filter((day) => day.status === "ABSENT" && day.date >= since && !remarkOf(day.remarks));

  return (
    <div className="space-y-6">
      <PageHeader title={a.title} child={child} />

      {unexplained.length > 0 && (
        <section className="flex items-start gap-3 rounded-2xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-5">
          <CalendarX aria-hidden className="w-6 h-6 flex-shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <h2 className="font-semibold text-red-800 dark:text-red-300">{a.absenceAlert}</h2>
            <p className="mt-1 text-sm text-red-700 dark:text-red-300">
              {a.recentAbsences.replace("{name}", child.full_name).replace("{count}", String(unexplained.length)).replace("{days}", String(RECENT_DAYS))}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {unexplained.map((day) => <Badge key={day.attendance_id} tone="bad">{dates.day(day.date, { weekday: "short", month: "short", day: "numeric" })}</Badge>)}
            </div>
          </div>
        </section>
      )}

      <div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <StatCard label={a.overallRate} value={total.days ? `${Math.round((total.present / total.days) * 100)}%` : null} />
          <StatCard label={t.common.present} value={total.present} />
          <StatCard label={t.common.late} value={total.late} />
          <StatCard
            label={t.common.absent}
            value={total.absent + total.excused}
            hint={total.excused > 0 ? `${a.excused}: ${total.excused}` : undefined}
          />
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{a.lastSixMonths}</p>
      </div>

      <Tabs
        label={a.title}
        active={view}
        onChange={setView}
        tabs={[
          { key: "calendar", label: a.calendar },
          { key: "summary", label: a.monthlySummary },
        ]}
      />

      {view === "calendar" ? (
        <MonthCalendar base={base} />
      ) : summary.data.length === 0 ? (
        <EmptyState message={a.noAttendanceSummary} />
      ) : (
        <Card className="divide-y divide-slate-100 dark:divide-slate-700">
          {summary.data.map((month) => (
            <div key={month.period} className="p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold text-slate-900 dark:text-white">{dates.month(month.period)}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.common.present}: {month.present} &middot; {t.common.late}: {month.late} &middot; {t.common.absent}: {month.absent}
                  {month.excused > 0 && <> &middot; {a.excused}: {month.excused}</>}
                </p>
              </div>
              <div className="mt-2">
                <PercentBar percent={month.percentage} label={dates.month(month.period)} />
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

function MonthCalendar({ base }: { base: string }) {
  const t = useParentText();
  const a = t.attendance;
  const dates = useParentDates();
  const thisMonth = periodOf(new Date());
  const [period, setPeriod] = useState(thisMonth);

  const [year, month] = period.split("-").map(Number);
  const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7; // the week starts on Monday
  const result = useParentData<{ attendance: Day[] }>(
    `${base}/daily?start_date=${period}-01&end_date=${period}-${dayCount}&page=1&limit=${dayCount}`
  );

  const labels: Record<string, string> = { PRESENT: t.common.present, LATE: t.common.late, ABSENT: t.common.absent, EXCUSED: a.excused };
  const labelOf = (status: string) => labels[status] ?? status;
  const byDate = new Map((result.data?.attendance ?? []).map((day) => [day.date, day]));
  const notable = [...byDate.values()].filter((day) => day.status !== "PRESENT" || remarkOf(day.remarks));

  const navButton = "rounded-xl border border-slate-200 dark:border-slate-600 p-2 text-slate-600 dark:text-slate-300 transition hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500";

  return (
    <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr] items-start">
      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <button type="button" aria-label={a.previousMonth} onClick={() => setPeriod(shiftPeriod(period, -1))} className={navButton}>
            <ChevronLeft aria-hidden className="w-5 h-5" />
          </button>
          <h2 aria-live="polite" className="font-semibold text-slate-900 dark:text-white">{dates.month(period)}</h2>
          <button type="button" aria-label={a.nextMonth} disabled={period >= thisMonth} onClick={() => setPeriod(shiftPeriod(period, 1))} className={navButton}>
            <ChevronRight aria-hidden className="w-5 h-5" />
          </button>
        </div>

        {result.failed ? (
          <div className="mt-4"><LoadFailed onRetry={result.reload} /></div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-xs font-medium text-slate-500 dark:text-slate-400" aria-hidden>
              {[1, 2, 3, 4, 5, 6, 0].map((day) => <span key={day}>{dates.weekday(day)}</span>)}
            </div>
            <ol className={`mt-2 grid grid-cols-7 gap-1 sm:gap-1.5 transition-opacity ${result.loading ? "opacity-40" : ""}`} aria-busy={result.loading}>
              {Array.from({ length: dayCount }, (_, index) => {
                const date = `${period}-${String(index + 1).padStart(2, "0")}`;
                const day = byDate.get(date);
                const status = day ? STATUS[day.status] : undefined;
                const Icon = status?.icon;
                const label = day ? `${dates.day(date)}: ${labelOf(day.status)}${remarkOf(day.remarks) ? ` (${remarkOf(day.remarks)})` : ""}` : dates.day(date);
                return (
                  <li
                    key={date}
                    title={label}
                    aria-label={label}
                    style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
                    className={`flex h-12 sm:h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-sm tabular-nums ${
                      status?.cell ?? (day ? "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300" : "text-slate-400 dark:text-slate-500")
                    }`}
                  >
                    {index + 1}
                    {Icon && <Icon aria-hidden className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  </li>
                );
              })}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              {Object.entries(STATUS).map(([status, { tone, icon: Icon }]) => (
                <Badge key={status} tone={tone}><Icon aria-hidden className="w-3.5 h-3.5" />{labelOf(status)}</Badge>
              ))}
            </div>
          </>
        )}
      </Card>

      {!result.failed && !result.loading && (
        <Card className="p-5">
          <h2 className="font-semibold text-slate-900 dark:text-white">{a.absentAndLateDays}</h2>
          {byDate.size === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{a.noRecordsThisMonth}</p>
          ) : notable.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{a.fullAttendance}</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-700">
              {notable.map((day) => (
                <li key={day.attendance_id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{dates.day(day.date, { weekday: "long", month: "long", day: "numeric" })}</p>
                    {remarkOf(day.remarks) && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{a.remark} {remarkOf(day.remarks)}</p>}
                  </div>
                  <Badge tone={STATUS[day.status]?.tone}>{labelOf(day.status)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
