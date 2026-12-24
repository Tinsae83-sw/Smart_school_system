"use client";

import { FormEvent, useState } from "react";
import { PARENT_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { parentTranslations } from "@/translations/parent";

export default function ChildAssociationPage() {
  const { language } = useLanguage();
  const t = parentTranslations[language === "am" ? "am" : "en"];
  const [studentNumber, setStudentNumber] = useState("");
  const [relationship, setRelationship] = useState("Guardian");
  const [reason, setReason] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const token = getToken("PARENT");
    const response = await fetch(`${PARENT_API_BASE}/children/request`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ student_number: studentNumber, relationship, reason }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(body?.error || t.common.associationError);
      return;
    }
    toast.success(t.common.associationSuccess);
  }

  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-2xl font-bold">{t.common.associationTitle}</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm">{t.common.associationStudentNumber}<input required value={studentNumber} onChange={(event) => setStudentNumber(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 dark:bg-slate-800" /></label>
        <label className="block text-sm">{t.common.associationRelationship}<select value={relationship} onChange={(event) => setRelationship(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 dark:bg-slate-800"><option value="Father">{t.profile.relationshipNames.Father}</option><option value="Mother">{t.profile.relationshipNames.Mother}</option><option value="Guardian">{t.profile.relationshipNames.Guardian}</option></select></label>
        <label className="block text-sm">{t.common.associationReason}<textarea required value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 dark:bg-slate-800" /></label>
        <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">{t.common.associationSubmit}</button>
      </form>
    </main>
  );
}
