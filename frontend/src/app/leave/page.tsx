"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";
import { AUTH_CONFIGS, getAuthenticatedRole, getToken, UserRole } from "@/lib/auth";
import { toast } from "@/components/Toast";
import { useLanguage } from "@/contexts/LanguageContext";
import LanguageToggle from "@/components/LanguageToggle";
import ThemeToggle from "@/components/ThemeToggle";

const ALLOWED_ROLES: UserRole[] = ["VP_ACADEMIC", "VP_ADMINISTRATION", "DEPARTMENT_HEAD", "TEACHER"];
const LEAVE_TYPES = ["ANNUAL", "SICK", "EMERGENCY", "MATERNITY", "PATERNITY"] as const;

type LeaveRequest = {
  leave_id: number;
  leave_type: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: string;
  rejection_reason?: string | null;
  created_at: string;
};

function todayInputValue() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function StaffLeavePage() {
  const { language } = useLanguage();
  const isAm = language === "am";
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<LeaveRequest | null>(null);
  const [dashboardHref, setDashboardHref] = useState("/");
  const [allowed, setAllowed] = useState(true);

  const [leaveType, setLeaveType] = useState<string>("ANNUAL");
  const [startDate, setStartDate] = useState<string>(todayInputValue());
  const [endDate, setEndDate] = useState<string>(todayInputValue());
  const [reason, setReason] = useState<string>("");

  const t = isAm
    ? {
        title: "የፈቃድ ጥያቄዎች",
        subtitle: "አዲስ የፈቃድ ጥያቄ ያስገቡ፣ ሁኔታዎን ይከታተሉ ወይም በመጠባበቅ ላይ ያለ ጥያቄ ይሰርዙ።",
        back: "ወደ ዳሽቦርድ ተመለስ",
        notAllowed: "የእርስዎ ሚና የፈቃድ ጥያቄዎችን ማስገባት አይችልም።",
        formTitle: "አዲስ የፈቃድ ጥያቄ",
        leaveType: "የፈቃድ አይነት",
        startDate: "የመጀመሪያ ቀን",
        endDate: "የመጨረሻ ቀን",
        reason: "ምክንያት",
        reasonPlaceholder: "የፈቃድ ጥያቄዎን ምክንያት ያብራሩ...",
        submit: "ጥያቄ አስገባ",
        submitting: "በማስገባት ላይ...",
        listTitle: "የእኔ ጥያቄዎች",
        loading: "በመጫን ላይ...",
        empty: "እስካሁን ምንም የፈቃድ ጥያቄ አላስገቡም።",
        days: "ቀን(ናት)",
        rejectionReason: "የውድቅ ምክንያት",
        cancel: "ጥያቄ ሰርዝ",
        confirmTitle: "የፈቃድ ጥያቄውን መሰረዝ ይፈልጋሉ?",
        confirmBody: "ይህ በመጠባበቅ ላይ ያለ የፈቃድ ጥያቄ ይሰረዛል።",
        keep: "ተወው",
        confirmCancel: "አዎ፣ ሰርዝ",
        cancelling: "በመሰረዝ ላይ...",
        loadError: "የፈቃድ ጥያቄዎችን መጫን አልተቻለም።",
        submitSuccess: "የፈቃድ ጥያቄው ተልኳል።",
        submitError: "የፈቃድ ጥያቄውን ማስገባት አልተቻለም።",
        cancelSuccess: "የፈቃድ ጥያቄው ተሰርዟል።",
        cancelError: "የፈቃድ ጥያቄውን መሰረዝ አልተቻለም።",
        pastStart: "የመጀመሪያ ቀን ያለፈ ቀን መሆን አይችልም።",
        endBeforeStart: "የመጨረሻ ቀን ከመጀመሪያ ቀን በፊት መሆን አይችልም።",
        reasonShort: "ምክንያት ቢያንስ 3 ፊደላት መሆን አለበት።",
      }
    : {
        title: "Leave Requests",
        subtitle: "Submit a leave request, track approval status, or cancel a pending request.",
        back: "Back to dashboard",
        notAllowed: "Your role cannot submit staff leave requests.",
        formTitle: "New Leave Request",
        leaveType: "Leave type",
        startDate: "Start date",
        endDate: "End date",
        reason: "Reason",
        reasonPlaceholder: "Describe the reason for your leave request...",
        submit: "Submit request",
        submitting: "Submitting...",
        listTitle: "My Requests",
        loading: "Loading...",
        empty: "You have not submitted any leave requests yet.",
        days: "day(s)",
        rejectionReason: "Rejection reason",
        cancel: "Cancel request",
        confirmTitle: "Cancel this leave request?",
        confirmBody: "This pending leave request will be marked as cancelled.",
        keep: "Keep",
        confirmCancel: "Yes, cancel",
        cancelling: "Cancelling...",
        loadError: "Unable to load leave requests.",
        submitSuccess: "Leave request submitted.",
        submitError: "Unable to submit leave request.",
        cancelSuccess: "Leave request cancelled.",
        cancelError: "Unable to cancel leave request.",
        pastStart: "Start date cannot be in the past.",
        endBeforeStart: "End date cannot be before start date.",
        reasonShort: "Reason must be at least 3 characters.",
      };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const role = getAuthenticatedRole();
      if (role && AUTH_CONFIGS[role]?.dashboardPath) {
        setDashboardHref(AUTH_CONFIGS[role].dashboardPath);
      }
      if (!role || !ALLOWED_ROLES.includes(role)) {
        setAllowed(false);
        return;
      }
      setAllowed(true);
      const token = getToken(role);
      const response = await fetch(`${API_BASE}/leave/mine`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      if (!response.ok) throw new Error();
      setRequests(await response.json());
    } catch {
      toast.error(t.loadError);
    } finally {
      setLoading(false);
    }
  }, [t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const today = todayInputValue();
    if (startDate < today) {
      toast.error(t.pastStart);
      return;
    }
    if (endDate < startDate) {
      toast.error(t.endBeforeStart);
      return;
    }
    if (reason.trim().length < 3) {
      toast.error(t.reasonShort);
      return;
    }

    setSubmitting(true);
    try {
      const role = getAuthenticatedRole();
      const token = role ? getToken(role) : null;
      const response = await fetch(`${API_BASE}/leave`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          leave_type: leaveType,
          start_date: startDate,
          end_date: endDate,
          reason: reason.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error(data.error || t.submitError);
        return;
      }
      toast.success(t.submitSuccess);
      setReason("");
      await load();
    } catch {
      toast.error(t.submitError);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmCancel() {
    if (!confirmCancel) return;
    setCancellingId(confirmCancel.leave_id);
    try {
      const role = getAuthenticatedRole();
      const token = role ? getToken(role) : null;
      const response = await fetch(`${API_BASE}/leave/mine/${confirmCancel.leave_id}/cancel`, {
        method: "PATCH",
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error(data.error || t.cancelError);
        return;
      }
      toast.success(t.cancelSuccess);
      setConfirmCancel(null);
      await load();
    } catch {
      toast.error(t.cancelError);
    } finally {
      setCancellingId(null);
    }
  }

  const statusBadge = (status: string) => {
    switch (status) {
      case "APPROVED":
        return "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300";
      case "REJECTED":
        return "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300";
      case "CANCELLED":
        return "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300";
      default:
        return "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
    }
  };

  const locale = isAm ? "am-ET" : "en-US";
  const formatDate = (value: string) => new Date(value).toLocaleDateString(locale, { timeZone: "UTC" });

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-900 dark:text-slate-100 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={dashboardHref}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            {t.back}
          </Link>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>

        <div>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.subtitle}</p>
        </div>

        {!allowed ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
            {t.notAllowed}
          </div>
        ) : (
          <>
            <form
              onSubmit={(event) => void handleSubmit(event)}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6"
            >
              <h2 className="text-lg font-bold">{t.formTitle}</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="leave-type" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t.leaveType}
                  </label>
                  <select
                    id="leave-type"
                    value={leaveType}
                    onChange={(event) => setLeaveType(event.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {LEAVE_TYPES.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="leave-start" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t.startDate}
                  </label>
                  <input
                    id="leave-start"
                    type="date"
                    min={todayInputValue()}
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="leave-end" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t.endDate}
                  </label>
                  <input
                    id="leave-end"
                    type="date"
                    min={startDate || todayInputValue()}
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="leave-reason" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t.reason}
                </label>
                <textarea
                  id="leave-reason"
                  rows={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder={t.reasonPlaceholder}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
                >
                  {submitting ? t.submitting : t.submit}
                </button>
              </div>
            </form>

            <section className="space-y-3">
              <h2 className="text-lg font-bold">{t.listTitle}</h2>
              {loading ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t.loading}</p>
              ) : requests.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                  {t.empty}
                </div>
              ) : (
                requests.map((item) => (
                  <article
                    key={item.leave_id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold">{item.leave_type}</span>
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge(item.status)}`}>
                            {item.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {formatDate(item.start_date)} – {formatDate(item.end_date)} · {item.total_days} {t.days}
                        </p>
                        <p className="text-sm text-slate-700 dark:text-slate-200">{item.reason}</p>
                        {item.rejection_reason && (
                          <p className="text-xs text-rose-700 dark:text-rose-300">
                            <strong>{t.rejectionReason}:</strong> {item.rejection_reason}
                          </p>
                        )}
                      </div>
                      {item.status === "PENDING" && (
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(item)}
                          disabled={cancellingId === item.leave_id}
                          className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                        >
                          {t.cancel}
                        </button>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </div>

      {confirmCancel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => cancellingId === null && setConfirmCancel(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-lg font-bold">{t.confirmTitle}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t.confirmBody}</p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={cancellingId !== null}
                onClick={() => setConfirmCancel(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {t.keep}
              </button>
              <button
                type="button"
                disabled={cancellingId !== null}
                onClick={() => void handleConfirmCancel()}
                className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
              >
                {cancellingId !== null ? t.cancelling : t.confirmCancel}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
