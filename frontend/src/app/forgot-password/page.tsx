"use client";

import { FormEvent, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { API_BASE } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [developmentResetUrl, setDevelopmentResetUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    setDevelopmentResetUrl("");

    try {
      const response = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() })
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "Unable to send the reset link. Please try again.");
        return;
      }

      setMessage(data.message || "If an active account exists for that email, a reset link has been sent.");
      if (data.resetUrl) setDevelopmentResetUrl(data.resetUrl);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 dark:bg-slate-900 flex items-center justify-center px-6 py-12">
      <div className="max-w-md w-full bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl p-8">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-navy-500 to-teal-700 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg overflow-hidden">
            <Image src="/school-logo.jpg" alt="School Logo" width={64} height={64} className="w-full h-full object-cover" priority />
          </div>
          <p className="text-sm uppercase tracking-[0.3em] text-navy-600 dark:text-teal-400 font-semibold">Yekatit 25/67 Secondary School</p>
          <h1 className="mt-4 text-3xl font-bold text-slate-900 dark:text-slate-100">Forgot password</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Enter your account email and we will send a reset link if the account is active.</p>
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
              className="mt-2 w-full rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
              placeholder="your@email.com"
              required
            />
          </div>

          {error ? <div role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</div> : null}
          {message ? (
            <div role="status" className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200">
              <p>{message}</p>
              {developmentResetUrl ? (
                <a href={developmentResetUrl} className="font-semibold underline">Open development reset link</a>
              ) : null}
            </div>
          ) : null}

          <button
            type="submit"
            className="w-full rounded-2xl bg-navy-600 px-5 py-3 text-white font-semibold transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:bg-slate-400"
            disabled={loading}
          >
            {loading ? "Sending..." : "Send reset link"}
          </button>
          <Link href="/login" className="block text-center text-sm font-medium text-teal-700 hover:underline dark:text-teal-300">Back to sign in</Link>
        </form>
      </div>
    </main>
  );
}
