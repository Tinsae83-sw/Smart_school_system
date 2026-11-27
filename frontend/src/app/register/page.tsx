"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, GraduationCap, KeyRound, UserRound } from "lucide-react";
import { API_BASE } from "@/lib/api";

type RegistrableRole = "STUDENT" | "PARENT";

type SchoolClass = { class_id: number; class_name: string; academic_year: string };

type RegistrationResult = { full_name: string; email: string; role: RegistrableRole };

const inputClass =
  "mt-2 w-full rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500";
const labelClass = "block text-sm font-medium text-slate-700 dark:text-slate-300";
const cardSectionClass = "rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40 p-5";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function suggestStudentNumber(): string {
  const serial = String(Math.floor(Math.random() * 10000)).padStart(4, "0");
  return `STU-${new Date().getFullYear()}-${serial}`;
}

function initialForm() {
  return {
    full_name: "",
    email: "",
    phone_number: "",
    password: "",
    confirm_password: "",
    student_number: suggestStudentNumber(),
    enrollment_date: today(),
    current_class_id: "",
    date_of_birth: "",
    gender: "",
    relationship: "",
    address: "",
    preferred_language: "English",
  };
}

export default function RegisterPage() {
  const [role, setRole] = useState<RegistrableRole>("STUDENT");
  const [form, setForm] = useState(initialForm);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<RegistrationResult | null>(null);

  useEffect(() => {
    let active = true;
    async function loadClasses() {
      try {
        const response = await fetch(`${API_BASE}/public/classes`);
        if (!response.ok) return;
        const payload = await response.json();
        if (active && Array.isArray(payload.data)) {
          setClasses(payload.data);
        }
      } catch {
        // The class list is optional; registration still works without it.
      }
    }
    loadClasses();
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof ReturnType<typeof initialForm>>(
    key: K,
    value: ReturnType<typeof initialForm>[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (form.password !== form.confirm_password) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const base = {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone_number: form.phone_number.trim() || undefined,
        password: form.password,
        role,
      };

      const payload =
        role === "STUDENT"
          ? {
              ...base,
              student_number: form.student_number.trim(),
              enrollment_date: form.enrollment_date,
              current_class_id: form.current_class_id ? Number(form.current_class_id) : undefined,
              date_of_birth: form.date_of_birth || undefined,
              gender: form.gender || undefined,
            }
          : {
              ...base,
              relationship: form.relationship,
              address: form.address.trim() || undefined,
              preferred_language: form.preferred_language,
            };

      const response = await fetch(`${API_BASE}/public/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setError(data?.error || "Registration failed. Please try again.");
        return;
      }

      setResult({ full_name: base.full_name, email: base.email, role });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function startOver() {
    setForm(initialForm());
    setResult(null);
    setError("");
  }

  const roleTabs: { value: RegistrableRole; label: string; icon: React.ElementType }[] = [
    { value: "STUDENT", label: "Student", icon: GraduationCap },
    { value: "PARENT", label: "Parent", icon: UserRound },
  ];

  const required = <span className="text-rose-500"> *</span>;

  return (
    <main className="min-h-screen bg-slate-100 dark:bg-slate-900 flex items-center justify-center px-6 py-12">
      <div className="max-w-lg w-full bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl p-8">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-navy-500 to-teal-700 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg overflow-hidden">
            <img src="/school-logo.jpg" alt="School Logo" className="w-full h-full object-cover" />
          </div>
          <p className="text-sm uppercase tracking-[0.3em] text-navy-600 dark:text-teal-400 font-semibold">
            Yekatit 25/67 Secondary School
          </p>
          <h1 className="mt-4 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {result ? "Registration complete" : "Create your account"}
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {result
              ? "Your account is ready. You can sign in right away."
              : "Register as a student or parent to access the portal."}
          </p>
        </div>

        {result ? (
          <div className="space-y-6">
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/30 px-5 py-4">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                  {result.full_name}
                </p>
                <p className="text-sm text-emerald-600 dark:text-emerald-400">{result.email}</p>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <Link
                href="/login"
                className="w-full text-center rounded-2xl bg-navy-600 px-5 py-3 text-white font-semibold transition hover:bg-navy-700"
              >
                Go to sign in
              </Link>
              <button
                type="button"
                onClick={startOver}
                className="w-full rounded-2xl border border-slate-300 dark:border-slate-600 px-5 py-3 text-slate-700 dark:text-slate-300 font-semibold transition hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Register another account
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-6 border-b border-slate-200 dark:border-slate-700">
              <nav className="flex gap-8">
                {roleTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = role === tab.value;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => {
                        setRole(tab.value);
                        setError("");
                      }}
                      className={`flex items-center gap-2 pb-4 px-1 text-sm font-semibold transition-colors ${
                        isActive
                          ? "text-teal-600 dark:text-teal-400 border-b-2 border-teal-600 dark:border-teal-400"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {tab.label}
                    </button>
                  );
                })}
              </nav>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <section className={cardSectionClass}>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Account details</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Full name{required}</label>
                    <input
                      required
                      minLength={3}
                      value={form.full_name}
                      onChange={(e) => update("full_name", e.target.value)}
                      className={inputClass}
                      placeholder="Your full name"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Email{required}</label>
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(e) => update("email", e.target.value)}
                      className={inputClass}
                      placeholder="your@email.com"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Phone number</label>
                    <input
                      value={form.phone_number}
                      onChange={(e) => update("phone_number", e.target.value)}
                      pattern="\+251[0-9]{9}"
                      placeholder="+251911000000"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Password{required}</label>
                    <input
                      required
                      type="password"
                      minLength={8}
                      value={form.password}
                      onChange={(e) => update("password", e.target.value)}
                      className={inputClass}
                      placeholder="Password123!"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Confirm password{required}</label>
                    <input
                      required
                      type="password"
                      minLength={8}
                      value={form.confirm_password}
                      onChange={(e) => update("confirm_password", e.target.value)}
                      className={inputClass}
                      placeholder="Re-enter password"
                    />
                  </div>
                </div>
              </section>

              {role === "STUDENT" && (
                <section className={cardSectionClass}>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Student details</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>Student number{required}</label>
                      <div className="flex gap-2">
                        <input
                          required
                          pattern="STU-\d{4}-\d{4}"
                          value={form.student_number}
                          onChange={(e) => update("student_number", e.target.value)}
                          className={`${inputClass} font-mono`}
                        />
                        <button
                          type="button"
                          onClick={() => update("student_number", suggestStudentNumber())}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-2xl border border-slate-300 dark:border-slate-600 px-3 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-600 transition"
                        >
                          <KeyRound className="h-4 w-4" />
                          Generate
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Format: STU-YYYY-NNNN</p>
                    </div>
                    <div>
                      <label className={labelClass}>Class</label>
                      <select
                        value={form.current_class_id}
                        onChange={(e) => update("current_class_id", e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select a class</option>
                        {classes.map((c) => (
                          <option key={c.class_id} value={c.class_id}>
                            {c.class_name} ({c.academic_year})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Enrollment date{required}</label>
                      <input
                        required
                        type="date"
                        value={form.enrollment_date}
                        onChange={(e) => update("enrollment_date", e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Date of birth</label>
                      <input
                        type="date"
                        value={form.date_of_birth}
                        onChange={(e) => update("date_of_birth", e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Gender</label>
                      <select
                        value={form.gender}
                        onChange={(e) => update("gender", e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select gender</option>
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                      </select>
                    </div>
                  </div>
                </section>
              )}

              {role === "PARENT" && (
                <section className={cardSectionClass}>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Parent details</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>Relationship{required}</label>
                      <select
                        required
                        value={form.relationship}
                        onChange={(e) => update("relationship", e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select relationship</option>
                        <option value="Father">Father</option>
                        <option value="Mother">Mother</option>
                        <option value="Guardian">Guardian</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Preferred language</label>
                      <select
                        value={form.preferred_language}
                        onChange={(e) => update("preferred_language", e.target.value)}
                        className={inputClass}
                      >
                        <option value="English">English</option>
                        <option value="Amharic">አማርኛ (Amharic)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Address</label>
                      <input
                        value={form.address}
                        onChange={(e) => update("address", e.target.value)}
                        className={inputClass}
                        placeholder="Your address"
                      />
                    </div>
                  </div>
                </section>
              )}

              {error ? (
                <div className="text-sm text-red-600 dark:text-red-400">{error}</div>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-2xl bg-navy-600 px-5 py-3 text-white font-semibold transition hover:bg-navy-700 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {submitting ? "Creating account..." : "Create account"}
              </button>

              <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                Already have an account?{" "}
                <Link href="/login" className="font-semibold text-teal-600 dark:text-teal-400 hover:underline">
                  Sign in
                </Link>
              </p>
            </form>
          </>
        )}
      </div>
    </main>
  );
}