"use client";

import { useLanguage } from "@/contexts/LanguageContext";

export default function PersonalInfoReadOnlyNotice({ className = "" }: { className?: string }) {
  const { language } = useLanguage();
  const text =
    language === "am"
      ? "ይህን መረጃ ለመቀየር የስርዓት አስተዳዳሪን ያነጋግሩ።"
      : "Contact the system administrator to change this information.";
  return (
    <p className={`rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-600 dark:bg-slate-700/50 dark:text-slate-300 ${className}`}>
      {text}
    </p>
  );
}
