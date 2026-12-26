"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";
import { toast } from "@/components/Toast";
import { AUTH_CONFIGS, getAuthenticatedRole, getToken } from "@/lib/auth";
import { useLanguage } from "@/contexts/LanguageContext";
import LanguageToggle from "@/components/LanguageToggle";
import ThemeToggle from "@/components/ThemeToggle";

type Session = {
  session_id: number;
  login_time: string;
  last_activity: string;
  expires_at?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  is_current?: boolean;
};

type PendingRevoke =
  | { type: "one"; sessionId: number; label: string }
  | { type: "others"; count: number };

export default function OwnSessionsPage() {
  const { language } = useLanguage();
  const isAm = language === "am";
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState<PendingRevoke | null>(null);
  const [dashboardHref, setDashboardHref] = useState("/");

  const t = isAm
    ? {
        title: "የእኔ ክፍለ-ጊዜያት",
        subtitle: "ንቁ መግቢያዎችዎን ይመልከቱ እና ሌሎች መሳሪያዎችን ያቋርጡ።",
        back: "ወደ ዳሽቦርድ ተመለስ",
        revokeAllOthers: "ሁሉንም ሌሎች ክፍለ-ጊዜያት ሰርዝ",
        revoke: "ሰርዝ",
        currentSession: "የአሁኑ ክፍለ-ጊዜ",
        loading: "ክፍለ-ጊዜያትን በመጫን ላይ...",
        empty: "ምንም ንቁ ክፍለ-ጊዜ የለም።",
        ipUnavailable: "አይፒ አይገኝም",
        uaUnavailable: "የመሳሪያ መረጃ አይገኝም",
        login: "መግቢያ",
        activity: "የመጨረሻ እንቅስቃሴ",
        expires: "ያበቃል",
        noExpiry: "የማብቂያ ቀን አልተገለጸም",
        loadError: "ክፍለ-ጊዜያትን መጫን አልተቻለም።",
        revokeError: "ክፍለ-ጊዜውን መሰረዝ አልተቻለም።",
        revokedOne: "ክፍለ-ጊዜው ተሰርዟል።",
        revokedOthers: "ሁሉም ሌሎች ክፍለ-ጊዜያት ተሰርዘዋል።",
        confirmTitleOne: "ይህን ክፍለ-ጊዜ መሰረዝ ይፈልጋሉ?",
        confirmBodyOne: "ይህ መሳሪያ ወዲያውኑ ከመለያዎ ይወጣል።",
        confirmTitleOthers: "ሁሉንም ሌሎች ክፍለ-ጊዜያት መሰረዝ ይፈልጋሉ?",
        confirmBodyOthers: "የአሁኑ ክፍለ-ጊዜዎ እንደተከፈተ ይቆያል፣ ሌሎች {count} ክፍለ-ጊዜያት ግን ይቋረጣሉ።",
        cancel: "ሰርዝ",
        confirm: "አረጋግጥ እና ሰርዝ",
        working: "በመሰረዝ ላይ...",
        otherSessionsNote: "ይህ ክፍለ-ጊዜ እዚህ አይሰረዝም። ለመውጣት 'ውጣ' የሚለውን ይጠቀሙ።",
      }
    : {
        title: "My sessions",
        subtitle: "Review your active sign-ins and revoke access on other devices.",
        back: "Back to dashboard",
        revokeAllOthers: "Revoke all other sessions",
        revoke: "Revoke",
        currentSession: "Current session",
        loading: "Loading sessions...",
        empty: "No active sessions.",
        ipUnavailable: "IP unavailable",
        uaUnavailable: "User agent unavailable",
        login: "Login",
        activity: "Activity",
        expires: "Expires",
        noExpiry: "Expiry unavailable",
        loadError: "Unable to load sessions.",
        revokeError: "Unable to revoke session.",
        revokedOne: "Session revoked.",
        revokedOthers: "All other sessions revoked.",
        confirmTitleOne: "Revoke this session?",
        confirmBodyOne: "This device will be signed out of your account immediately.",
        confirmTitleOthers: "Revoke all other sessions?",
        confirmBodyOthers: "Your current session will stay signed in, and {count} other session(s) will be signed out.",
        cancel: "Cancel",
        confirm: "Confirm revoke",
        working: "Revoking...",
        otherSessionsNote: "Your current session cannot be revoked here. Use Sign out instead.",
      };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const role = getAuthenticatedRole();
      if (role && AUTH_CONFIGS[role]?.dashboardPath) {
        setDashboardHref(AUTH_CONFIGS[role].dashboardPath);
      }
      const token = role ? getToken(role) : null;
      const response = await fetch(`${API_BASE}/sessions/mine`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      if (!response.ok) throw new Error();
      setSessions(await response.json());
    } catch {
      toast.error(t.loadError);
    } finally {
      setLoading(false);
    }
  }, [t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  const otherSessionsCount = sessions.filter((session) => !session.is_current).length;

  async function executeRevoke() {
    if (!pendingRevoke) return;
    setRevoking(true);
    try {
      const role = getAuthenticatedRole();
      const token = role ? getToken(role) : null;
      const url = pendingRevoke.type === "one"
        ? `${API_BASE}/sessions/mine/${pendingRevoke.sessionId}`
        : `${API_BASE}/sessions/mine`;
      const response = await fetch(url, {
        method: "DELETE",
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        toast.error(data.error || t.revokeError);
        return;
      }
      toast.success(pendingRevoke.type === "one" ? t.revokedOne : t.revokedOthers);
      setPendingRevoke(null);
      await load();
    } catch {
      toast.error(t.revokeError);
    } finally {
      setRevoking(false);
    }
  }

  const locale = isAm ? "am-ET" : "en-US";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-900 dark:text-slate-100 sm:px-6">
      <div className="mx-auto max-w-4xl">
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

        <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t.title}</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.subtitle}</p>
          </div>
          <button
            type="button"
            disabled={loading || otherSessionsCount === 0 || revoking}
            onClick={() => setPendingRevoke({ type: "others", count: otherSessionsCount })}
            className="rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t.revokeAllOthers}
          </button>
        </div>

        {loading ? (
          <p className="mt-8 text-sm text-slate-600 dark:text-slate-400">{t.loading}</p>
        ) : sessions.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            {t.empty}
          </p>
        ) : (
          <div className="mt-6 space-y-3">
            {sessions.map((session) => (
              <article
                key={session.session_id}
                className={`rounded-2xl border p-4 shadow-sm sm:p-5 ${
                  session.is_current
                    ? "border-teal-300 bg-teal-50/70 dark:border-teal-700 dark:bg-teal-950/30"
                    : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {session.ip_address || t.ipUnavailable}
                      </p>
                      {session.is_current && (
                        <span className="inline-flex items-center rounded-full bg-teal-600 px-2.5 py-0.5 text-[11px] font-semibold text-white dark:bg-teal-500 dark:text-slate-950">
                          {t.currentSession}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                      {session.user_agent || t.uaUnavailable}
                    </p>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      {t.login}: {new Date(session.login_time).toLocaleString(locale)} ·{" "}
                      {t.activity}: {new Date(session.last_activity).toLocaleString(locale)} ·{" "}
                      {t.expires}: {session.expires_at ? new Date(session.expires_at).toLocaleString(locale) : t.noExpiry}
                    </p>
                    {session.is_current && (
                      <p className="mt-2 text-xs text-teal-800 dark:text-teal-300">{t.otherSessionsNote}</p>
                    )}
                  </div>
                  {!session.is_current && (
                    <button
                      type="button"
                      disabled={revoking}
                      onClick={() => setPendingRevoke({
                        type: "one",
                        sessionId: session.session_id,
                        label: session.ip_address || t.ipUnavailable,
                      })}
                      className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                    >
                      {t.revoke}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {pendingRevoke && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="revoke-confirm-title"
          onClick={() => !revoking && setPendingRevoke(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="revoke-confirm-title" className="text-lg font-bold">
              {pendingRevoke.type === "one" ? t.confirmTitleOne : t.confirmTitleOthers}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {pendingRevoke.type === "one"
                ? `${t.confirmBodyOne} (${pendingRevoke.label})`
                : t.confirmBodyOthers.replace("{count}", String(pendingRevoke.count))}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={revoking}
                onClick={() => setPendingRevoke(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={revoking}
                onClick={() => void executeRevoke()}
                className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-50"
              >
                {revoking ? t.working : t.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
