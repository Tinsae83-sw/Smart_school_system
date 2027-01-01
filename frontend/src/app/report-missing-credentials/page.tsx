"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { admissionsApi } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import ThemeToggle from "@/components/ThemeToggle";

export default function ReportMissingCredentialsPage() {
  const { language } = useLanguage();
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const amharic = language === "am";

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const response = await admissionsApi.post("/credential-delivery-reports", {
        reference: reference.trim(),
        email: email.trim(),
      });
      if (!response.ok) {
        setError(response.status === 429
          ? (amharic ? "ብዙ ሪፖርቶች ተልከዋል። እባክዎ ቆይተው ይሞክሩ።" : "Too many reports. Please try again later.")
          : (amharic ? "ሪፖርቱን ማስገባት አልተቻለም። ዝርዝሩን ያረጋግጡና እንደገና ይሞክሩ።" : "Unable to submit the report. Check the details and try again."));
        return;
      }
      setSubmitted(true);
    } catch {
      setError(amharic
        ? "ሪፖርቱን ማስገባት አልተቻለም። እባክዎ እንደገና ይሞክሩ።"
        : "Unable to submit the report. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10 dark:bg-slate-900">
      <div className="mx-auto max-w-lg">
        <div className="mb-5 flex justify-end"><ThemeToggle /></div>
        <section className="rounded-2xl bg-white p-6 shadow dark:bg-slate-800 sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {amharic ? "የመግቢያ መረጃዬን አላገኘሁም" : "I didn't receive my credentials"}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {amharic
              ? "የማመልከቻ ቁጥርዎን ወይም የተማሪ ቁጥርዎን እና የመግቢያ መረጃው ይላክበታል ብለው የጠበቁትን ኢሜይል ያስገቡ።"
              : "Enter your application ID or student number and the email address where you expected your login details."}
          </p>

          {submitted ? (
            <div role="status" className="mt-6 rounded-xl border border-teal-300 bg-teal-50 p-4 text-sm text-teal-900 dark:border-teal-700 dark:bg-teal-950 dark:text-teal-100">
              {amharic
                ? "ይህ ከመዝገባችን ጋር ከተዛመደ ሬጂስትራሩ ተነግሮታል።"
                : "If this matches our records, the Registrar has been notified."}
            </div>
          ) : (
            <form onSubmit={submitReport} className="mt-6 space-y-4">
              <div>
                <label htmlFor="reference" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  {amharic ? "የማመልከቻ መለያ ወይም የተማሪ ቁጥር" : "Application ID or student number"}
                </label>
                <input
                  id="reference"
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  required
                  maxLength={30}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="expected-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  {amharic ? "የጠበቁት ኢሜይል" : "Expected email"}
                </label>
                <input
                  id="expected-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  maxLength={150}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                />
              </div>
              {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {submitting
                  ? (amharic ? "በመላክ ላይ..." : "Submitting...")
                  : (amharic ? "ሪፖርት ላክ" : "Report missing credentials")}
              </button>
            </form>
          )}
          <Link href="/login" className="mt-6 inline-block text-sm font-medium text-teal-700 hover:underline dark:text-teal-300">
            {amharic ? "ወደ መግቢያ ተመለስ" : "Back to sign in"}
          </Link>
        </section>
      </div>
    </main>
  );
}
