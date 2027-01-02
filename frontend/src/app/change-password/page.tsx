"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_BASE } from "@/lib/api";
import {
  AUTH_CONFIGS,
  clearPasswordChangeSession,
  getAuthenticatedRole,
  getPasswordChangeSession,
  getToken,
  getUser,
  setAuth,
  type PasswordChangeSession
} from "@/lib/auth";
import { v, validateField, validateForm, type ValidationRules } from "@/lib/validation";
import ThemeToggle from "@/components/ThemeToggle";

const RULES: ValidationRules = {
  currentPassword: [v.required("Current password")],
  newPassword: [v.required("New password"), v.password()],
  confirmPassword: [v.required("Confirm new password"), v.matches("newPassword", "Passwords do not match.")],
};

const INPUT_BASE =
  "mt-2 w-full rounded-2xl border bg-white dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500";

function inputClass(invalid: boolean) {
  return `${INPUT_BASE} ${invalid ? "border-rose-500 dark:border-rose-500" : "border-slate-300 dark:border-slate-600"}`;
}

export default function ChangePasswordPage() {
  const router = useRouter();
  const [session, setSession] = useState<PasswordChangeSession | null>(null);
  const [isForcedFlow, setIsForcedFlow] = useState(false);
  const [ready, setReady] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function validateOnBlur(field: "currentPassword" | "newPassword" | "confirmPassword", value: string) {
    const message = validateField(value, RULES[field], { currentPassword, newPassword, confirmPassword });
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }

  useEffect(() => {
    const pendingSession = getPasswordChangeSession();
    if (pendingSession) {
      setSession(pendingSession);
      setIsForcedFlow(true);
      setReady(true);
      return;
    }

    const role = getAuthenticatedRole();
    const token = role ? getToken(role) : null;
    const user = role ? getUser(role) : null;
    if (role && token && user) {
      setSession({ role, token, user });
      setIsForcedFlow(false);
    } else {
      setIsForcedFlow(true);
      setError("Your password change session is missing or expired. Please sign in again.");
    }
    setReady(true);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!session) {
      setError("Your password change session is missing or expired. Please sign in again.");
      return;
    }
    const { isValid, errors } = validateForm({ currentPassword, newPassword, confirmPassword }, RULES);
    setFieldErrors(errors);
    if (!isValid) return;
    if (newPassword === currentPassword) {
      setFieldErrors({ newPassword: "New password must be different from your current password." });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/auth/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`
        },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "Unable to change the password. Please try again.");
        return;
      }

      clearPasswordChangeSession();
      const updatedUser = {
        ...(typeof session.user === "object" && session.user !== null ? session.user : {}),
        must_change_password: false,
        mustChangePassword: false
      };
      setAuth(session.role, session.token, updatedUser);
      router.replace(AUTH_CONFIGS[session.role].dashboardPath);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const content = (
    <div className="max-w-md w-full bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl p-8">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-navy-500 to-teal-700 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg overflow-hidden">
            <Image src="/school-logo.jpg" alt="School Logo" width={64} height={64} className="w-full h-full object-cover" priority />
          </div>
          <p className="text-sm uppercase tracking-[0.3em] text-navy-600 dark:text-teal-400 font-semibold">Yekatit 25/67 Secondary School</p>
          <h1 className="mt-4 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {session?.user?.must_change_password ? "Choose a new password" : "Reset password"}
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {session?.user?.must_change_password
              ? "For your security, you must replace the temporary password before accessing your dashboard."
              : "Enter your current password and choose a new password."}
          </p>
        </div>

        {!ready ? (
          <p className="text-center text-sm text-slate-500">Checking your session...</p>
        ) : !session ? (
          <div className="space-y-6">
            {error ? <div role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</div> : null}
            <Link href="/login" className="block w-full rounded-2xl bg-navy-600 px-5 py-3 text-center text-white font-semibold transition hover:bg-navy-700">Back to sign in</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label htmlFor="currentPassword" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {session?.user?.must_change_password ? "Temporary password" : "Current password"}
              </label>
              <input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                onBlur={() => validateOnBlur("currentPassword", currentPassword)}
                className={inputClass(Boolean(fieldErrors.currentPassword))}
                placeholder={session?.user?.must_change_password ? "Temporary password" : "Current password"}
                required
              />
              {fieldErrors.currentPassword ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{fieldErrors.currentPassword}</p> : null}
            </div>
            <div>
              <label htmlFor="newPassword" className="block text-sm font-medium text-slate-700 dark:text-slate-300">New password</label>
              <input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                onBlur={() => validateOnBlur("newPassword", newPassword)}
                className={inputClass(Boolean(fieldErrors.newPassword))}
                placeholder="NewPassword123!"
                minLength={8}
                required
              />
              {fieldErrors.newPassword ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{fieldErrors.newPassword}</p> : null}
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">At least 8 characters with uppercase, lowercase, a number, and a special character (!@#$%^&amp;*).</p>
            </div>
            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Confirm new password</label>
              <input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                onBlur={() => validateOnBlur("confirmPassword", confirmPassword)}
                className={inputClass(Boolean(fieldErrors.confirmPassword))}
                placeholder="Re-enter your new password"
                minLength={8}
                required
              />
              {fieldErrors.confirmPassword ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{fieldErrors.confirmPassword}</p> : null}
            </div>
            {error ? <div role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</div> : null}
            <button
              type="submit"
              className="w-full rounded-2xl bg-navy-600 px-5 py-3 text-white font-semibold transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:bg-slate-400"
              disabled={loading}
            >
              {loading ? "Saving..." : "Change password"}
            </button>
            {isForcedFlow ? (
              <Link href="/login" className="block text-center text-sm font-medium text-teal-700 hover:underline dark:text-teal-300">Back to sign in</Link>
            ) : null}
          </form>
        )}
    </div>
  );

  if (!isForcedFlow && session) {
    return <div className="flex justify-center py-6">{content}</div>;
  }

  return (
    <main className="relative min-h-screen bg-slate-100 dark:bg-slate-900 flex items-center justify-center px-6 py-12">
      <div className="absolute right-6 top-6"><ThemeToggle /></div>
      {content}
    </main>
  );
}
