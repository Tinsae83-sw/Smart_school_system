"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AUTH_CONFIGS, setAuth, setPasswordChangeSession } from "@/lib/auth";
import { API_BASE } from "@/lib/api";
import { v, validateField, validateForm, type ValidationRules } from "@/lib/validation";
import ThemeToggle from "@/components/ThemeToggle";
import { useLanguage } from "@/contexts/LanguageContext";

const LOGIN_RULES: ValidationRules = {
  email: [v.required("Email"), v.email()],
  password: [v.required("Password")],
};

const OTP_RULES: ValidationRules = {
  otp: [v.required("Verification code"), v.pattern(/^\d{6}$/, "Verification code must be the 6-digit code we sent you.")],
};

const INPUT_BASE =
  "mt-2 w-full rounded-2xl border bg-white dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500";

function inputClass(invalid: boolean) {
  return `${INPUT_BASE} ${invalid ? "border-rose-500 dark:border-rose-500" : "border-slate-300 dark:border-slate-600"}`;
}

export default function LoginPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [requiresOtp, setRequiresOtp] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [unlockAt, setUnlockAt] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (!unlockAt) return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((new Date(unlockAt).getTime() - Date.now()) / 1000));
      setCountdown(remaining);
      if (remaining === 0) setUnlockAt(null);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [unlockAt]);

  function validateOnBlur(field: string, value: string, rules: ValidationRules, values: Record<string, string>) {
    const message = validateField(value, rules[field], values);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("reason");
    if (reason === "logged-out") setNotice("You have been logged out. Please sign in again.");
    if (reason === "expired") setNotice("Your session ended or expired. Please sign in again.");
  }, []);

  function acceptLogin(data: { token?: string; user?: { role?: keyof typeof AUTH_CONFIGS } }) {
    const role = data.user?.role;
    if (!role || !AUTH_CONFIGS[role] || !data.token) {
      setError("The server returned an invalid sign-in response.");
      return;
    }

    setAuth(role, data.token, data.user);
    router.replace(AUTH_CONFIGS[role].dashboardPath);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setUnlockAt(null);
    setCountdown(0);
    const { isValid, errors } = validateForm({ email, password }, LOGIN_RULES);
    setFieldErrors(errors);
    if (!isValid) return;
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password })
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (data.unlockAt) {
          setUnlockAt(data.unlockAt);
        } else {
          setUnlockAt(null);
          setCountdown(0);
        }
        const attempts = typeof data.attemptsLeft === "number"
          ? ` ${data.attemptsLeft} attempt${data.attemptsLeft === 1 ? "" : "s"} left.`
          : "";
        setError(`${data.error || "Login failed. Please try again."}${attempts}`);
        return;
      }

      setUnlockAt(null);
      setCountdown(0);

      const mustChangePassword = data.mustChangePassword || data.user?.must_change_password;
      if (mustChangePassword) {
        const role = data.user?.role as keyof typeof AUTH_CONFIGS | undefined;
        if (!role || !AUTH_CONFIGS[role] || !data.token) {
          setError("The server returned an invalid sign-in response.");
          return;
        }
        setPasswordChangeSession({ role, token: data.token, user: data.user });
        router.replace("/change-password");
        return;
      }

      if (data.requiresOtp) {
        setRequiresOtp(true);
        return;
      }

      acceptLogin(data);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleOtpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { isValid, errors } = validateForm({ otp }, OTP_RULES);
    setFieldErrors(errors);
    if (!isValid) return;
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE}/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, otp })
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "OTP verification failed.");
        return;
      }

      acceptLogin(data);
    } catch {
      setError("Unable to connect to the backend.");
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
          <h1 className="mt-4 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {requiresOtp ? "Verify code" : "Sign in"}
          </h1>
        </div>

        {notice ? (
          <div role="status" className="mb-6 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200">
            {notice}
          </div>
        ) : null}

        {requiresOtp ? (
          <form onSubmit={handleOtpSubmit} className="space-y-6">
            <div>
              <label htmlFor="otp" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Verification code</label>
              <input
                id="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                onBlur={() => validateOnBlur("otp", otp, OTP_RULES, { otp })}
                className={inputClass(Boolean(fieldErrors.otp))}
                placeholder="6-digit code"
                required
              />
              {fieldErrors.otp ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{fieldErrors.otp}</p> : null}
            </div>
            {error ? (
              <div role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
                {unlockAt && countdown > 0 ? (
                  <span className="block mt-1 font-semibold">
                    Unlocked in {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, "0")}
                  </span>
                ) : null}
              </div>
            ) : null}
            <button
              type="submit"
              className="w-full rounded-2xl bg-navy-600 px-5 py-3 text-white font-semibold transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:bg-slate-400"
              disabled={loading}
            >
              {loading ? "Verifying..." : "Verify code"}
            </button>
            <button type="button" onClick={() => { setRequiresOtp(false); setError(""); setFieldErrors({}); }} className="w-full text-sm text-teal-700 hover:underline dark:text-teal-300">
              Back to sign in
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setUnlockAt(null);
                  setCountdown(0);
                  setError("");
                }}
                onBlur={() => validateOnBlur("email", email, LOGIN_RULES, { email, password })}
                className={inputClass(Boolean(fieldErrors.email))}
                placeholder="your@email.com"
                required
              />
              {fieldErrors.email ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{fieldErrors.email}</p> : null}
            </div>
            <div>
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="password" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Password</label>
                <Link href="/forgot-password" className="text-sm font-medium text-teal-700 hover:underline dark:text-teal-300">Forgot password?</Link>
              </div>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onBlur={() => validateOnBlur("password", password, LOGIN_RULES, { email, password })}
                className={inputClass(Boolean(fieldErrors.password))}
                placeholder="Password123!"
                required
              />
              {fieldErrors.password ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{fieldErrors.password}</p> : null}
            </div>
            {error ? (
              <div role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
                {unlockAt && countdown > 0 ? (
                  <span className="block mt-1 font-semibold">
                    Unlocked in {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, "0")}
                  </span>
                ) : null}
              </div>
            ) : null}
            <button
              type="submit"
              className="w-full rounded-2xl bg-navy-600 px-5 py-3 text-white font-semibold transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:bg-slate-400"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>
        )}
        {!requiresOtp && (
          <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-300">
            <Link href="/report-missing-credentials" className="font-medium text-teal-700 hover:underline dark:text-teal-300">
              {language === "am" ? "የመግቢያ መረጃዬን አላገኘሁም" : "I didn't receive my login details"}
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
