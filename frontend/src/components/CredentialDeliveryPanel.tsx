"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateRegistrarText } from "@/translations/registrar";

export interface DeliveryRow {
  delivery_id: number;
  user_id: number;
  role: string;
  email: string;
  channel: string;
  status: "SENT" | "FAILED" | string;
  reason?: string | null;
  attempted_at: string;
  attempted_by?: number | null;
  temp_password_viewed_at?: string | null;
  temp_password_viewed_by?: number | null;
}

export interface DeliverySummary {
  email_configured: boolean;
  has_failed_attempt: boolean;
  can_view_temporary_password: boolean;
  latest_status: string | null;
  history: DeliveryRow[];
}

interface CredentialDeliveryPanelProps {
  title?: string;
  loadSummary: () => Promise<DeliverySummary>;
  onResend?: () => Promise<{ message?: string } | void>;
  onActiveStudentRecovery?: (confirmation: {
    confirmed_no_other_delivery: boolean;
    reason: string;
  }) => Promise<{ message?: string } | void>;
  recoveryRequiresConfirmation?: boolean;
  isStudentAccount?: boolean;
  onResendApproval?: () => Promise<{ message?: string } | void>;
  noGuardianAvailable?: boolean;
  onViewPassword: () => Promise<{
    temporary_password: string;
    temporary_password_expires_at?: string | null;
    viewed_at?: string;
  }>;
  mustChangePassword?: boolean;
}

export default function CredentialDeliveryPanel({
  title,
  loadSummary,
  onResend,
  onActiveStudentRecovery,
  recoveryRequiresConfirmation = true,
  isStudentAccount = false,
  onResendApproval,
  noGuardianAvailable = false,
  onViewPassword,
  mustChangePassword = true,
}: CredentialDeliveryPanelProps) {
  const { language } = useLanguage();
  const isAm = language === "am";

  const [summary, setSummary] = useState<DeliverySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [recoveryConfirmOpen, setRecoveryConfirmOpen] = useState(false);
  const [recoveryConfirmed, setRecoveryConfirmed] = useState(false);
  const [recoveryReason, setRecoveryReason] = useState("");
  const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
  const [revealedExpiry, setRevealedExpiry] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await loadSummary();
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : isAm ? "ታሪክ መጫን አልተቻለም።" : "Unable to load delivery history.");
    } finally {
      setLoading(false);
    }
  }, [loadSummary, isAm]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleResend() {
    if (!onResend) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await onResend();
      setNotice(
        (res && res.message) ||
          (isAm ? "መግቢያ መረጃዎች ወደ ኢሜይል ሰርቨር ተልከዋል።" : "Credentials sent to mail server.")
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : isAm ? "ዳግም መላክ አልተሳካም።" : "Resend failed.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleResendApproval() {
    if (!onResendApproval) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await onResendApproval();
      setNotice(res?.message || (isAm ? "የተቀባይነት ኢሜይሉ እንደገና ተልኳል።" : "Approval email retry completed."));
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : isAm ? "ኢሜይሉን ዳግም መላክ አልተሳካም።" : "Approval email resend failed.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleActiveStudentRecovery() {
    if (!onActiveStudentRecovery) return;
    if (recoveryRequiresConfirmation && (!recoveryConfirmed || recoveryReason.trim().length < 10)) {
      setError(isAm
        ? "ማረጋገጫውን ያድርጉ እና ቢያንስ 10 ቁምፊ ያለው ምክንያት ያስገቡ።"
        : "Confirm the recovery and provide a reason of at least 10 characters.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await onActiveStudentRecovery({
        confirmed_no_other_delivery: recoveryConfirmed,
        reason: recoveryReason.trim(),
      });
      setNotice(res?.message || (isAm ? "የመግቢያ መረጃዎች በድጋሚ ተሞክረዋል።" : "Credential recovery attempt completed."));
      setRecoveryConfirmOpen(false);
      setRecoveryConfirmed(false);
      setRecoveryReason("");
      await refresh();
    } catch (err) {
      const message = err instanceof Error
        ? err.message
        : isAm ? "የመግቢያ መረጃ መመለስ አልተሳካም።" : "Credential recovery failed.";
      setRecoveryConfirmOpen(false);
      await refresh();
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmView() {
    setBusy(true);
    setError("");
    try {
      const res = await onViewPassword();
      setRevealedPassword(res.temporary_password);
      setRevealedExpiry(res.temporary_password_expires_at || null);
      setConfirmOpen(false);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : isAm ? "ጊዜያዊ የይለፍ ቃል ማሳየት አልተቻለም።" : "Unable to view temporary password.");
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  }

  const smtpDisabled = summary ? !summary.email_configured : false;
  const canView = Boolean(summary?.can_view_temporary_password && mustChangePassword);
  const latestApprovalAttempt = summary?.history.find((row) => row.channel === "APPROVAL");
  const hasFailedApprovalEmail = latestApprovalAttempt?.status === "FAILED";
  const showStudentRecoveryHelp = isStudentAccount
    && Boolean(onActiveStudentRecovery)
    && (noGuardianAvailable || hasFailedApprovalEmail);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {title || (isAm ? "የመግቢያ መረጃ መላኪያ ታሪክ" : "Credential delivery history")}
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {onResend && mustChangePassword && (
            <button
              type="button"
              disabled={busy || smtpDisabled}
              onClick={() => void handleResend()}
              title={
                smtpDisabled
                  ? isAm
                    ? "የኢሜይል አገልግሎት (SMTP) አልተዋቀረም።"
                    : "Email service (SMTP) is not configured on the server."
                  : undefined
              }
              className="rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-teal-400 dark:text-teal-300 dark:hover:bg-teal-900/30"
            >
              {isAm ? "መግቢያ መረጃዎችን ዳግም ላክ" : "Resend credentials"}
            </button>
          )}
          {onActiveStudentRecovery && mustChangePassword && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRevealedPassword(null);
                setRevealedExpiry(null);
                setRecoveryConfirmed(false);
                setRecoveryReason("");
                setRecoveryConfirmOpen(true);
              }}
              className="rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-teal-400 dark:text-teal-300 dark:hover:bg-teal-900/30"
            >
              {isAm ? "መግቢያ መረጃዎችን መልስ" : "Resend credentials"}
            </button>
          )}
          {onResendApproval && hasFailedApprovalEmail && (
            <button
              type="button"
              disabled={busy || smtpDisabled}
              onClick={() => void handleResendApproval()}
              title={smtpDisabled
                ? (isAm ? "የኢሜይል አገልግሎት (SMTP) አልተዋቀረም።" : "Email service (SMTP) is not configured on the server.")
                : undefined}
              className="rounded-lg border border-amber-600 px-3 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-400 dark:text-amber-300 dark:hover:bg-amber-900/30"
            >
              {isAm ? "የተቀባይነት ኢሜይል ዳግም ላክ" : "Resend approval email"}
            </button>
          )}
          {canView && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRevealedPassword(null);
                setRevealedExpiry(null);
                setConfirmOpen(true);
              }}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-50"
            >
              {isAm ? "ጊዜያዊ የይለፍ ቃል እይ" : "View temporary password"}
            </button>
          )}
        </div>
      </div>

      {noGuardianAvailable && (
        <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          {isAm
            ? "ለዚህ ተማሪ አሳዳጊ ስለሌለ የተማሪው የተቀባይነት ኢሜይል ብቸኛው የኢሜይል ማሳወቂያ ነው። የመላኪያ ሁኔታውን ያረጋግጡ።"
            : "No guardian is available for this student; the student's approval email is the only email notification. Verify its delivery status."}
        </p>
      )}

      {showStudentRecoveryHelp && (
        <p className="mt-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-900 dark:border-teal-800 dark:bg-teal-950/30 dark:text-teal-200">
          {isAm
            ? "የተማሪው ጊዜያዊ የይለፍ ቃል ካለፈ ወይም ካልደረሰው፣ ከታች ያለውን “Resend credentials” ይጠቀሙ። ኢሜይል ካልተሳካ አዲሱን ጊዜያዊ የይለፍ ቃል “View temporary password” በማረጋገጥ ማየት ይችላሉ።"
            : "If the student's temporary password expired or was never delivered, use this student's Resend credentials action. If email delivery fails, confirm the warning and use View temporary password to recover access without email."}
        </p>
      )}

      {smtpDisabled && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          {isAm
            ? onActiveStudentRecovery
              ? "የኢሜይል አገልግሎት የለም። የተማሪ መግቢያ መረጃን ዳግም ማመንጨት እና በማረጋገጫ ማየት ይችላሉ።"
              : "የኢሜይል አገልግሎት (SMTP) ስላልተዋቀረ ዳግም መላክ ተዘግቷል። ከማረጋገጫ በኋላ ጊዜያዊ የይለፍ ቃሉን ማየት ይችላሉ።"
            : onActiveStudentRecovery
              ? "Email is not configured. You can still issue/store a fresh student temporary password and view it after confirming the warning."
              : "Email service (SMTP) is not configured, so resend is disabled. You can view the temporary password after confirming the warning."}
        </p>
      )}

      {notice && (
        <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </p>
      )}

      {revealedPassword && (
        <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950/40">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                {isAm
                  ? "ጊዜያዊ የይለፍ ቃል (አንድ ጊዜ ብቻ ይታያል)"
                  : "Temporary password (shown once)"}
              </p>
              <code className="mt-1 block select-all rounded bg-white px-2 py-1 font-mono text-sm font-bold text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                {revealedPassword}
              </code>
              {revealedExpiry && (
                <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-300">
                  {isAm ? "ጊዜው የሚያበቃው፡ " : "Expires: "}
                  {new Date(revealedExpiry).toLocaleString(isAm ? "am-ET" : "en-US")}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setRevealedPassword(null)}
              className="text-xs font-semibold text-amber-800 underline dark:text-amber-200"
            >
              {isAm ? "ደብቅ" : "Hide"}
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 overflow-x-auto">
        {loading ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAm ? "በመጫን ላይ..." : "Loading..."}
          </p>
        ) : !summary || summary.history.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAm ? "እስካሁን ምንም የመላኪያ ሙከራ የለም።" : "No delivery attempts recorded yet."}
          </p>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-700">
            <thead>
              <tr className="text-left text-slate-500 dark:text-slate-400">
                <th className="py-1.5 pr-3 font-medium">{isAm ? "ጊዜ" : "Time"}</th>
                <th className="py-1.5 pr-3 font-medium">{isAm ? "አይነት" : "Type"}</th>
                <th className="py-1.5 pr-3 font-medium">{isAm ? "ሁኔታ" : "Status"}</th>
                <th className="py-1.5 pr-3 font-medium">{isAm ? "ምክንያት" : "Reason"}</th>
                <th className="py-1.5 font-medium">{isAm ? "በእጅ የታየበት" : "Manually viewed"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {summary.history.map((row) => (
                <tr key={row.delivery_id}>
                  <td className="whitespace-nowrap py-2 pr-3">
                    {new Date(row.attempted_at).toLocaleString(isAm ? "am-ET" : "en-US")}
                  </td>
                  <td className="py-2 pr-3">{row.channel === "APPROVAL" ? (isAm ? "ተቀባይነት" : "Approval email") : row.channel}</td>
                  <td className="py-2 pr-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 font-semibold ${
                        row.status === "SENT"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                          : "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200"
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                    {row.reason ? translateRegistrarText(row.reason, isAm ? "am" : "en") : "—"}
                  </td>
                  <td className="whitespace-nowrap py-2 text-slate-600 dark:text-slate-300">
                    {row.temp_password_viewed_at
                      ? `${new Date(row.temp_password_viewed_at).toLocaleString(isAm ? "am-ET" : "en-US")}${row.temp_password_viewed_by ? ` (#${row.temp_password_viewed_by})` : ""}`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-800">
            <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isAm ? "ማስጠንቀቂያ" : "Security warning"}
            </h4>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {isAm
                ? "ይህ የመግቢያ መረጃን ያጋልጣል። ለትክክለኛው ሰው መስጠትዎን ያረጋግጡ።"
                : "This exposes a credential. Make sure you are handing it to the right person."}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200"
              >
                {isAm ? "ሰርዝ" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmView()}
                className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {isAm ? "አረጋግጥ እና አሳይ" : "Confirm and view"}
              </button>
            </div>
          </div>
        </div>
      )}

      {recoveryConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-800">
            <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isAm ? "የተማሪ መግቢያ መረጃ መመለስ" : "Recover student access"}
            </h4>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {isAm
                ? "ይህ አዲስ ጊዜያዊ የይለፍ ቃል ሊያዘጋጅ እና ወደ ኢሜይል ሊልክ ይችላል። ኢሜይል ካልተሳካ በእጅ ማየት ይቻላል። ድርጊቱ ይመዘገባል።"
                : "This may issue a new temporary password and attempt email delivery. If delivery fails, it can be viewed manually. This action is audited."}
            </p>
            {recoveryRequiresConfirmation && (
              <>
                <label className="mt-4 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={recoveryConfirmed}
                    onChange={(event) => setRecoveryConfirmed(event.target.checked)}
                  />
                  <span>{isAm ? "ተማሪው መግቢያ መረጃውን የሚቀበልበት ሌላ መንገድ የለውም።" : "I confirm the student has no other way to receive the credentials."}</span>
                </label>
                <label className="mt-3 block text-sm text-slate-700 dark:text-slate-200">
                  {isAm ? "ምክንያት" : "Reason"}
                  <textarea
                    value={recoveryReason}
                    onChange={(event) => setRecoveryReason(event.target.value)}
                    maxLength={1000}
                    rows={3}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm dark:border-slate-600 dark:bg-slate-900"
                  />
                </label>
              </>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRecoveryConfirmOpen(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200"
              >
                {isAm ? "ሰርዝ" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={busy || (recoveryRequiresConfirmation && (!recoveryConfirmed || recoveryReason.trim().length < 10))}
                onClick={() => void handleActiveStudentRecovery()}
                className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {isAm ? "አረጋግጥ እና ቀጥል" : "Confirm and continue"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
