"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAuthenticatedRole, UserRole } from "@/lib/auth";
import AdmissionForm from "../components/AdmissionForm";

const ALLOWED: UserRole[] = ["ADMIN", "SUPER_ADMIN", "PRINCIPAL", "REGISTRAR"];

export default function RegisterPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    const role = getAuthenticatedRole();
    setAuthed(role !== null && ALLOWED.includes(role));
  }, []);

  if (authed === null) {
    return <div className="flex items-center justify-center py-20"><div className="w-10 h-10 border-4 border-navy-200 border-t-teal-600 rounded-full animate-spin" /></div>;
  }

  if (!authed) {
    return (
      <div className="max-w-md mx-auto mt-16 bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl p-8 text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Access Restricted</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Student admission registration is restricted to registrar and administrator accounts.
        </p>
        <Link href="/login" className="mt-6 inline-block rounded-2xl bg-navy-600 px-6 py-3 text-white font-semibold hover:bg-navy-700">
          Go to sign in
        </Link>
      </div>
    );
  }

  return <AdmissionForm />;
}
