"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { API_BASE } from "@/lib/api";
import { clearAllAuth } from "@/lib/auth";
import { v, validateField, validateForm, type ValidationRules } from "@/lib/validation";
import ThemeToggle from "@/components/ThemeToggle";

const RULES: ValidationRules = {
  password: [v.required("New password"), v.password()],
  confirmPassword: [v.required("Confirm new password"), v.matches("password", "Passwords do not match.")],
};

const INPUT_BASE =
  "mt-2 w-full rounded-2xl border bg-white dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500";

function inputClass(invalid: boolean) {
  return `${INPUT_BASE} ${invalid ? "border-rose-500 dark:border-rose-500" : "border-slate-300 dark:border-slate-600"}`;
}

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function validateOnBlur(field: "password" | "confirmPassword", value: string) {
    const message = validateField(value, RULES[field], { password, confirmPassword });
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }

  useEffect(() => {
    const resetToken = new URLSearchParams(window.location.search).get("token") || "";
    setToken(resetToken);
    setReady(true);
    if (!resetToken) setError("This reset link is incomplete. Please request a new one.");
    window.history.replaceState({}, "", "/reset-password");
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!token) {
      setError("This reset link is invalid. Please request a new one.");
      return;
    }

    const { isValid, errors } = validateForm({ password, confirmPassword }, RULES);
    setFieldErrors(errors);
    if (!isValid) return;

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, confirmPassword })
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "Unable to reset the password. Please request a new link.");
        return;
      }

      clearAllAuth();
      setSuccess(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative min-h-screen bg-slate-100 dark:bg-slate-900 flex items-center justify-center px-6 py-12">
      <div className="absolute right-6 top-6"><ThemeToggle /></div>
      <div className="max-w-md w-full bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl p-8">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-navy-500 to-teal-700 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg overflow-hidden">
            <Image src="/school-logo.jpg" alt="School Logo" width={64} height={64} className="w-full h-full object-cover" priority />
          </div>
          <p className="text-sm uppercase tracking-[0.3em] text-navy-600 dark:text-teal-400 font-semibold">Yekatit 25/67 Secondary School</p>
          <h1 className="mt-4 text-3xl font-bold text-slate-900 dark:text-slate-100">Reset password</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {success ? "Your password was changed and all previous sessions were signed out." : "Choose a strong new password. The reset link expires in 30 minutes."}
          </p>
        </div>

        {!ready ? (
          <p className="text-center text-sm text-slate-500">Checking reset link...</p>
        ) : success ? (
          <div className="space-y-6">
            <div role="status" className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200">
              Password reset successfully. Sign in with your new password.
            </div>
            <Link href="/login" className="block w-full rounded-2xl bg-navy-600 px-5 py-3 text-center text-white font-semibold transition hover:bg-navy-700">Continue to sign in</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700 dark:text-slate-300">New password</label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onBlur={() => validateOnBlur("password", password)}
                className={inputClass(Boolean(fieldErrors.password))}
                placeholder="NewPassword123!"
                minLength={8}
                required
              />
              {fieldErrors.password ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{fieldErrors.password}</p> : null}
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
              disabled={loading || !token}
            >
              {loading ? "Resetting..." : "Reset password"}
            </button>
            <Link href="/forgot-password" className="block text-center text-sm font-medium text-teal-700 hover:underline dark:text-teal-300">Request a new reset link</Link>
          </form>
        )}
      </div>
    </main>
  );
}
