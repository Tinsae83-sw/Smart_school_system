"use client";

import { useState } from "react";
import { useParentDates, useParentText } from "./useParentData";

export type TrendPoint = { period: string; score: number };

const GRID = [100, 75, 50, 25, 0];

/**
 * Average score per month as columns. Hover, tap or focus a column to read it;
 * the newest month always shows its value, and screen readers get a table.
 */
export default function TrendChart({ points }: { points: TrendPoint[] }) {
  const t = useParentText();
  const dates = useParentDates();
  const [active, setActive] = useState<string | null>(null);
  const shown = points.find((point) => point.period === active) ?? points[points.length - 1];

  return (
    <div>
      <p className="text-sm text-slate-600 dark:text-slate-300" aria-hidden>
        {dates.month(shown.period)}: <span className="font-semibold text-slate-900 dark:text-white">{shown.score}%</span>
      </p>
      <div className="mt-4 flex gap-3" aria-hidden>
        <div className="relative w-8 h-44 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          {GRID.map((value) => (
            <span key={value} className="absolute right-0 translate-y-1/2" style={{ bottom: `${value}%` }}>{value}</span>
          ))}
        </div>
        <div className="relative flex-1 h-44">
          {GRID.map((value) => (
            <span
              key={value}
              className={`absolute inset-x-0 border-t ${value === 0 ? "border-slate-300 dark:border-slate-500" : "border-slate-100 dark:border-slate-700"}`}
              style={{ bottom: `${value}%` }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {points.map((point) => (
              <button
                key={point.period}
                type="button"
                tabIndex={-1}
                onMouseEnter={() => setActive(point.period)}
                onMouseLeave={() => setActive(null)}
                onClick={() => setActive(point.period)}
                className="relative flex-1 h-full cursor-default"
              >
                <span
                  className={`absolute bottom-0 left-1/2 -translate-x-1/2 w-6 rounded-t transition-opacity bg-orange-500 ${
                    active && active !== point.period ? "opacity-40" : ""
                  }`}
                  style={{ height: `${point.score}%` }}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 ml-11 flex text-xs text-slate-500 dark:text-slate-400" aria-hidden>
        {points.map((point) => (
          <span key={point.period} className="flex-1 text-center">{dates.month(point.period, "short")}</span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{t.dashboard.performanceTrend}</caption>
        <tbody>
          {points.map((point) => (
            <tr key={point.period}>
              <th scope="row">{dates.month(point.period)}</th>
              <td>{point.score}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
