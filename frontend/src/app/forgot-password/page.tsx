"use client";

import { FormEvent, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { API_BASE } from "@/lib/api";
import { v, validateField, validateForm, type ValidationRules } from "@/lib/validation";
import ThemeToggle from "@/components/ThemeToggle";
import LanguageToggle from "@/components/LanguageToggle";
import { useLanguage } from "@/contexts/LanguageContext";

const RULES: ValidationRules = {
  email: [v.required("Email"), v.email()],
};

const INPUT_BASE =
  "mt-2 w-full rounded-2xl border bg-white dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500";

export default function ForgotPasswordPage() {
  const { language } = useLanguage();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const t = (english: string, amharic: string) => language === "am" ? amharic : english;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const { isValid, errors } = validateForm({ email }, RULES);
    setFieldErrors(Object.fromEntries(Object.entries(errors).map(([field, value]) => [
      field,
      value ? t("Enter a valid email address.", "ትክክለኛ የኢሜይል አድራሻ ያስገቡ።") : value,
    ])));
    if (!isValid) return;
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() })
      });
      const data = await response.json().catch(() => ({}));

      const messages: Record<string, string> = language === "am" ? {
        ACCOUNT_NOT_REGISTERED: "በዚህ ኢሜይል የተመዘገበ መለያ የለም።",
        ADMISSION_PENDING: "የመግቢያ ማመልከቻዎ በሂደት ላይ ነው ወይም ማስተካከያ ይፈልጋል። እባክዎ የመግቢያ ጽሕፈት ቤቱን ያነጋግሩ።",
        ADMISSION_REJECTED: "የመግቢያ ማመልከቻዎ አልጸደቀም። እባክዎ የመግቢያ ጽሕፈት ቤቱን ያነጋግሩ።",
        ACCOUNT_DEACTIVATED: "ይህ መለያ ተሰናክሏል። እባክዎ አስተዳዳሪውን ያነጋግሩ።",
        ACCOUNT_LOCKED: `መለያው ተቆልፏል። እንደገና ይሞክሩ: ${data.retryAt ? new Date(data.retryAt).toLocaleString("am-ET") : "በኋላ"}።`,
        EMAIL_DELIVERY_FAILED: "ጊዜያዊ የይለፍ ቃሉን መላክ አልተቻለም። የአሁኑ የይለፍ ቃልዎ አልተቀየረም፤ እባክዎ በኋላ ይሞክሩ።",
        ACCOUNT_CHANGED: "መለያው በሂደቱ ወቅት ተቀይሯል። የይለፍ ቃሉ አልተቀየረም፤ እባክዎ እንደገና ይሞክሩ።",
        PASSWORD_UPDATE_FAILED: "ኢሜይሉ ተልኳል፣ ግን የይለፍ ቃሉ ማዘመን አልተቻለም። እባክዎ አስተዳዳሪውን ያነጋግሩ።",
        RECOVERY_EMAIL_RATE_LIMITED: "ብዙ ጊዜ ጠይቀዋል። እባክዎ በኋላ ይሞክሩ።",
      } : {
        ACCOUNT_NOT_REGISTERED: "No account is registered with this email address.",
        ADMISSION_PENDING: "Your admission is awaiting approval or requires corrections. Please contact the admissions office.",
        ADMISSION_REJECTED: "Your admission application was not approved. Please contact the admissions office.",
        ACCOUNT_DEACTIVATED: "This account is deactivated. Please contact the administrator.",
        ACCOUNT_LOCKED: `This account is locked. Try again after ${data.retryAt ? new Date(data.retryAt).toLocaleString() : "the time shown"}.`,
        EMAIL_DELIVERY_FAILED: "We could not send the temporary password. Your current password was not changed. Please try again later.",
        ACCOUNT_CHANGED: "Account status changed while processing. No password change was made; please try again.",
        PASSWORD_UPDATE_FAILED: "We could not update the password after sending the email. Please contact the administrator.",
        RECOVERY_EMAIL_RATE_LIMITED: "Too many temporary-password requests. Please try again later.",
      };
      if (!response.ok || data.code !== "TEMPORARY_PASSWORD_SENT") {
        const fallbackError = response.status === 429
          ? t("Too many reset requests. Please try again later.", "ብዙ የይለፍ ቃል ጥያቄዎች ተልከዋል። እባክዎ በኋላ ይሞክሩ።")
          : t(data.error || "Unable to process the password reset request.", "የይለፍ ቃል ጥያቄውን ማስኬድ አልተቻለም።");
        setError(messages[data.code] || fallbackError);
        return;
      }

      setMessage(t(
        "A temporary password was sent to your registered email. You must change it after signing in.",
        "ጊዜያዊ የይለፍ ቃል ወደ የተመዘገበው ኢሜይልዎ ተልኳል። ከገቡ በኋላ መቀየር አለብዎት።",
      ));
    } catch {
      setError(t("Network error. Please try again.", "የኔትወርክ ስህተት። እባክዎ እንደገና ይሞክሩ።"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative min-h-screen bg-slate-100 dark:bg-slate-900 flex items-center justify-center px-6 py-12">
      <div className="absolute right-6 top-6 flex gap-2"><LanguageToggle /><ThemeToggle /></div>
      <div className="max-w-md w-full bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl p-8">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-navy-500 to-teal-700 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg overflow-hidden">
            <Image src="/school-logo.jpg" alt="School Logo" width={64} height={64} className="w-full h-full object-cover" priority />
          </div>
          <p className="text-sm uppercase tracking-[0.3em] text-navy-600 dark:text-teal-400 font-semibold">Yekatit 25/67 Secondary School</p>
          <h1 className="mt-4 text-3xl font-bold text-slate-900 dark:text-slate-100">{t("Forgot password", "የይለፍ ቃል ረስተዋል")}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("Enter your account email. If eligible, we will email a temporary password. You will be asked to choose a new password after signing in.", "የመለያዎን ኢሜይል ያስገቡ። መለያው ብቁ ከሆነ ጊዜያዊ የይለፍ ቃል እንልካለን። ከገቡ በኋላ አዲስ የይለፍ ቃል እንዲያዘጋጁ ይጠየቃሉ።")}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t("Email", "ኢሜይል")}</label>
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
            {loading ? t("Sending...", "በመላክ ላይ...") : t("Send temporary password", "ጊዜያዊ የይለፍ ቃል ላክ")}
          </button>
          <Link href="/login" className="block text-center text-sm font-medium text-teal-700 hover:underline dark:text-teal-300">{t("Back to sign in", "ወደ መግቢያ ተመለስ")}</Link>
        </form>
      </div>
    </main>
  );
}
