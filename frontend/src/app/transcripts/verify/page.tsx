"use client";

import { FormEvent, useState } from "react";
import { API_BASE } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";

export default function TranscriptVerificationPage() {
  const { language } = useLanguage();
  const [serial, setSerial] = useState("");
  const [result, setResult] = useState<{ serial_number: string; issued_at: string; valid: boolean; revoked: boolean } | null>(null);
  const [error, setError] = useState("");

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError("");
    setResult(null);
    const response = await fetch(`${API_BASE}/transcripts/verify/${encodeURIComponent(serial.trim())}`);
    if (!response.ok) {
      setError("Transcript not found.");
      return;
    }
    setResult((await response.json()).data);
  }

  return (
    <main className="mx-auto min-h-screen max-w-xl p-6">
      <h1 className="text-2xl font-bold">{language === "am" ? "ኦፊሴላዊ የተማሪ ማስረጃ እውነት አረጋግጥ" : "Verify official transcript"}</h1>
      <form onSubmit={verify} className="mt-6 flex gap-2">
        <input value={serial} onChange={(event) => setSerial(event.target.value)} required placeholder="TR-2026-..." className="flex-1 rounded-lg border px-3 py-2 dark:bg-slate-800" />
        <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-white">{language === "am" ? "አረጋግጥ" : "Verify"}</button>
      </form>
      {error && <p role="alert" className="mt-6 text-rose-700">{error}</p>}
      {result && (
        <article className="mt-6 rounded-xl border p-4 dark:border-slate-700">
          <p className="font-semibold">{result.serial_number}</p>
          <p className="mt-1 text-sm">Issued: {new Date(result.issued_at).toLocaleDateString()}</p>
          <p className={`mt-2 font-semibold ${result.valid ? "text-emerald-700" : "text-rose-700"}`}>{result.valid ? "Valid" : "Revoked"}</p>
        </article>
      )}
    </main>
  );
}
