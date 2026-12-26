"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAuthenticatedRole, UserRole } from "@/lib/auth";
import AdmissionForm from "../components/AdmissionForm";
import ReturningStudentRegistration from "../components/ReturningStudentRegistration";
import { admissionsApi } from "@/lib/api";
import { useRegistrarTranslation } from "@/translations/registrar";

const ALLOWED: UserRole[] = ["PRINCIPAL", "REGISTRAR"];

export default function RegisterPage() {
  const tr = useRegistrarTranslation();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null);
  const [registrationError, setRegistrationError] = useState("");
  const [mode, setMode] = useState<"NEW_TRANSFER" | "RETURNING">("NEW_TRANSFER");

  useEffect(() => {
    const role = getAuthenticatedRole();
    setRole(role);
    setAuthed(role !== null && ALLOWED.includes(role));
    if (role !== null && ALLOWED.includes(role)) {
      admissionsApi.get("/registration-status")
        .then(async res => {
          const data = await res.json().catch(() => null);
          if (!res.ok) {
            setRegistrationError(data?.error || "Unable to check registration status.");
            setRegistrationOpen(false);
            return;
          }
          setRegistrationOpen(Boolean(data?.is_open));
        })
        .catch(() => {
          setRegistrationError("Unable to check registration status.");
          setRegistrationOpen(false);
        });
    }
  }, []);

  if (authed === null) {
    return <div className="flex items-center justify-center py-20"><div className="w-10 h-10 border-4 border-navy-200 border-t-teal-600 rounded-full animate-spin" /></div>;
  }

  if (!authed) {
    return (
      <div className="max-w-md mx-auto mt-16 bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl p-8 text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{tr("Access Restricted")}</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {tr("Student admission registration is restricted to principal and registrar accounts.")}
        </p>
        <Link href="/login" className="mt-6 inline-block rounded-2xl bg-navy-600 px-6 py-3 text-white font-semibold hover:bg-navy-700">
          {tr("Go to sign in")}
        </Link>
      </div>
    );
  }

  if (registrationOpen === null) {
    return <div className="text-center py-20 text-sm text-slate-500">{tr("Checking registration status...")}</div>;
  }

  if (!registrationOpen) {
    return (
      <div className="max-w-md mx-auto mt-16 rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-xl dark:border-rose-800 dark:bg-slate-800">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{tr("Registration closed")}</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {tr(registrationError || "The principal has closed student registration. Existing applications can still be viewed and processed.")}
        </p>
        <Link href="/registeral/applications" className="mt-6 inline-block rounded-2xl border border-slate-300 px-6 py-3 font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200">
          {tr("View existing applications")}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex gap-2 rounded-xl border border-slate-200 p-1 dark:border-slate-700">
        <button type="button" onClick={() => setMode("NEW_TRANSFER")}
          className={`flex-1 rounded-lg px-4 py-2 text-sm font-semibold ${mode === "NEW_TRANSFER" ? "bg-teal-700 text-white" : "text-slate-600 dark:text-slate-300"}`}>
          {tr("Grade 9 / Transfer")}
        </button>
        {role === "REGISTRAR" && (
          <button type="button" onClick={() => setMode("RETURNING")}
            className={`flex-1 rounded-lg px-4 py-2 text-sm font-semibold ${mode === "RETURNING" ? "bg-teal-700 text-white" : "text-slate-600 dark:text-slate-300"}`}>
            {tr("Returning Student")}
          </button>
        )}
      </div>
      {mode === "RETURNING" && role === "REGISTRAR"
        ? <ReturningStudentRegistration />
        : <AdmissionForm />}
    </div>
  );
}
