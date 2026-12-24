"use client";

import { FormEvent, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { API_BASE } from "@/lib/api";
import { v, validateField, validateForm, type ValidationRules } from "@/lib/validation";
import ThemeToggle from "@/components/ThemeToggle";

const RULES: ValidationRules = {
  email: [v.required("Email"), v.email()],
};

const INPUT_BASE =
  "mt-2 w-full rounded-2xl border bg-white dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { isValid, errors } = validateForm({ email }, RULES);
    setFieldErrors(errors);
    if (!isValid) return;
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() })
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "Unable to send the temporary password. Please try again.");
        return;
      }

      setMessage(data.message || "If an active account exists for that email, a temporary password has been sent.");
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
          <h1 className="mt-4 text-3xl font-bold text-slate-900 dark:text-slate-100">Forgot password</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Enter your account email and we will send a temporary password if the account is active. You will be asked to choose a new password after signing in.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onBlur={() => {
                const msg = validateField(email, RULES.email, { email });
                setFieldErrors((prev) => {
                  const next = { ...prev };
                  if (msg) next.email = msg;
                  else delete next.email;
                  return next;
                });
              }}
              className={`${INPUT_BASE} ${fieldErrors.email ? "border-rose-500 dark:border-rose-500" : "border-slate-300 dark:border-slate-600"}`}
              placeholder="your@email.com"
              required
            />
            {fieldErrors.email ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{fieldErrors.email}</p> : null}
          </div>

          {error ? <div role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</div> : null}
          {message ? (
            <div role="status" className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200">
              <p>{message}</p>
            </div>
          ) : null}

          <button
            type="submit"
            className="w-full rounded-2xl bg-navy-600 px-5 py-3 text-white font-semibold transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:bg-slate-400"
            disabled={loading}
          >
            {loading ? "Sending..." : "Send temporary password"}
          </button>
          <Link href="/login" className="block text-center text-sm font-medium text-teal-700 hover:underline dark:text-teal-300">Back to sign in</Link>
        </form>
      </div>
    </main>
  );
}
