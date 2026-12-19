"use client";

import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { parentTranslations } from "@/translations/parent";
import { useParent } from "./ParentContext";

type Result<T> = { path: string; data: T | null; failed: boolean };

/**
 * Loads one parent API path and keeps "loading", "failed" and "loaded" apart, so
 * a page never shows an empty list for data that has not arrived or could not be
 * read. A late answer for a previous path (another child) is ignored.
 */
export function useParentData<T>(path: string | null) {
  const { token, authFetch } = useParent();
  const [result, setResult] = useState<Result<T> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!path || !token) return;
    let active = true;
    authFetch(path)
      .then((data) => active && setResult({ path, data, failed: false }))
      .catch(() => active && setResult({ path, data: null, failed: true }));
    return () => {
      active = false;
    };
  }, [path, token, authFetch, attempt]);

  const reload = useCallback(() => {
    setResult((current) => (current?.failed ? null : current));
    setAttempt((current) => current + 1);
  }, []);

  /** Changes the loaded data in place, e.g. after a successful save. */
  const update = useCallback((change: (data: T) => T) => {
    setResult((current) => (current?.data ? { ...current, data: change(current.data) } : current));
  }, []);

  const current = result?.path === path ? result : null;
  return {
    data: current?.data ?? null,
    failed: current?.failed ?? false,
    loading: Boolean(path) && !current,
    reload,
    update,
  };
}

export function useParentText() {
  const { language } = useLanguage();
  return parentTranslations[language === "am" ? "am" : "en"];
}

/** Dates in the chosen language. Date-only values stay on their own day in every time zone. */
export function useParentDates() {
  const { language } = useLanguage();
  const locale = language === "am" ? "am-ET" : "en-US";
  return {
    day: (value: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) =>
      new Date(value).toLocaleDateString(locale, /^\d{4}-\d{2}-\d{2}$/.test(value) ? { ...options, timeZone: "UTC" } : options),
    /** "tomorrow", "in 3 days", … counted in calendar days */
    fromToday: (value: string) => {
      const midnight = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
      const days = Math.round((midnight(new Date(value)) - midnight(new Date())) / 86_400_000);
      return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
    },
    dateTime: (value: string) => new Date(value).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }),
    month: (period: string, format: "long" | "short" = "long") =>
      new Date(`${period}-01T00:00:00Z`).toLocaleDateString(locale, {
        month: format,
        ...(format === "long" ? { year: "numeric" } : {}),
        timeZone: "UTC",
      }),
    weekday: (day: number) =>
      new Date(Date.UTC(2024, 0, 7 + day)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }),
  };
}

/** Same scale as the teacher pages. */
export function letterFor(percent: number) {
  if (percent >= 90) return "A";
  if (percent >= 80) return "B";
  if (percent >= 70) return "C";
  if (percent >= 60) return "D";
  return "F";
}
