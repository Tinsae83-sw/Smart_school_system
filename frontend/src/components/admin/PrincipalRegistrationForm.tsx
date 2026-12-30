"use client";

import React, { FormEvent, useEffect, useMemo, useState } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { useLanguage } from "@/contexts/LanguageContext";
import EmailAutocompleteInput from "@/components/EmailAutocompleteInput";

export type PrincipalCreatedPayload = {
  user_id: number;
  employee_id?: string | null;
  email: string;
  temporary_password: string;
  temporary_password_expires_at: string;
  email_delivery: { sent: boolean; retry_available: boolean; error?: string };
};

type Policy = {
  minimum_appraisal_average: number;
  minimum_test_score: number;
  minimum_final_score: number;
  weights: { test: number; improvement_plan: number; presentation_interview: number };
  required_semesters: number;
  term_years: number;
  term_warning_days: number;
  min_age: number;
  max_age: number;
  max_experience_years: number;
  max_document_bytes: number;
};

const DEFAULT_POLICY: Policy = {
  minimum_appraisal_average: 85,
  minimum_test_score: 80,
  minimum_final_score: 70,
  weights: { test: 0.6, improvement_plan: 0.2, presentation_interview: 0.2 },
  required_semesters: 4,
  term_years: 5,
  term_warning_days: 90,
  min_age: 22,
  max_age: 65,
  max_experience_years: 44,
  max_document_bytes: 5 * 1024 * 1024,
};

function defaultSemesters(): { semester: string; score: string }[] {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  // Last 4 completed-or-current semesters in YYYY-S1 / YYYY-S2 format
  const curIdx = m >= 9 ? y * 2 : m === 1 ? (y - 1) * 2 : y * 2 + 1;
  return [curIdx - 3, curIdx - 2, curIdx - 1, curIdx].map((idx) => {
    const year = Math.floor(idx / 2);
    const sem = (idx % 2) + 1;
    return { semester: `${year}-S${sem}`, score: "" };
  });
}

function addYears(dateStr: string, years: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return "";
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y + years, mo - 1, d));
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toISOString().slice(0, 10);
}

function dobBounds(minAge: number, maxAge: number): { min: string; max: string } {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  const minDate = new Date(Date.UTC(y - maxAge, m, d));
  const maxDate = new Date(Date.UTC(y - minAge, m, d));
  return {
    min: minDate.toISOString().slice(0, 10),
    max: maxDate.toISOString().slice(0, 10),
  };
}

function calculateAge(dateStr: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (dob.getUTCFullYear() !== year || dob.getUTCMonth() !== month - 1 || dob.getUTCDate() !== day) {
    return null;
  }
  const now = new Date();
  let age = now.getUTCFullYear() - year;
  const monthDiff = now.getUTCMonth() - (month - 1);
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < day)) {
    age -= 1;
  }
  return age;
}

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";

export default function PrincipalRegistrationForm({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: (result: PrincipalCreatedPayload) => void;
}) {
  const { language } = useLanguage();
  const isAm = language === "am";

  const [policy, setPolicy] = useState<Policy>(DEFAULT_POLICY);
  const [values, setValues] = useState({
    first_name: "",
    middle_name: "",
    last_name: "",
    email: "",
    phone_number: "",
    gender: "",
    date_of_birth: "",
    experience_years: "",
    appointment_date: "",
    degree_type: "",
    leadership_commitment_signed: false,
    leadership_commitment_target_date: "",
    career_rank: "",
    exception_area_type: "",
    exception_justification: "",
    test_score: "",
    improvement_plan_score: "",
    interview_score: "",
    is_top_ranked_confirmed: false,
    selection_reference: "",
    previous_teaching_grade: "",
    previous_benefits: "",
  });
  const [appraisals, setAppraisals] = useState(defaultSemesters);
  const [files, setFiles] = useState<{
    leadership_commitment_document: File | null;
    exception_evidence_document: File | null;
    selection_evidence_document: File | null;
  }>({
    leadership_commitment_document: null,
    exception_evidence_document: null,
    selection_evidence_document: null,
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [failedRules, setFailedRules] = useState<string[]>([]);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const token = getToken("ADMIN");
    fetch(`${ADMIN_API_BASE}/users/principal-policy`, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data === "object" && data.weights) setPolicy({ ...DEFAULT_POLICY, ...data });
      })
      .catch(() => null);
  }, []);

  const appraisalAverage = useMemo(() => {
    const nums = appraisals.map((a) => Number(a.score)).filter((n, idx) => appraisals[idx].score.trim() !== "" && Number.isFinite(n));
    if (nums.length !== appraisals.length) return null;
    return Math.round((nums.reduce((s, n) => s + n, 0) / nums.length) * 100) / 100;
  }, [appraisals]);

  const finalScore = useMemo(() => {
    if (!values.test_score.trim() || !values.improvement_plan_score.trim() || !values.interview_score.trim()) return null;
    const t = Number(values.test_score);
    const p = Number(values.improvement_plan_score);
    const i = Number(values.interview_score);
    if (![t, p, i].every(Number.isFinite)) return null;
    return Math.round((t * policy.weights.test + p * policy.weights.improvement_plan + i * policy.weights.presentation_interview) * 100) / 100;
  }, [policy.weights, values.improvement_plan_score, values.interview_score, values.test_score]);

  const termEndDate = useMemo(
    () => (values.appointment_date ? addYears(values.appointment_date, policy.term_years) : ""),
    [policy.term_years, values.appointment_date],
  );

  const dobRange = useMemo(
    () => dobBounds(policy.min_age, policy.max_age),
    [policy.max_age, policy.min_age],
  );

  const calculatedAge = useMemo(
    () => (values.date_of_birth ? calculateAge(values.date_of_birth) : null),
    [values.date_of_birth],
  );

  const dobAgeMessage =
    calculatedAge !== null && (calculatedAge < policy.min_age || calculatedAge > policy.max_age)
      ? (isAm ? "ርዕሰ መምህሩ ከ22 እስከ 65 ዓመት ዕድሜ መሆን አለበት" : "Principal must be between 22 and 65 years old")
      : "";

  const setField = (key: keyof typeof values, value: string | boolean) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    setFailedRules([]);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("role", "PRINCIPAL");
      Object.entries(values).forEach(([key, val]) => {
        if (typeof val === "boolean") formData.append(key, val ? "true" : "false");
        else if (val !== "") formData.append(key, val);
      });
      formData.append("appraisal_semesters", JSON.stringify(appraisals));
      if (files.leadership_commitment_document) {
        formData.append("leadership_commitment_document", files.leadership_commitment_document);
      }
      if (files.exception_evidence_document) {
        formData.append("exception_evidence_document", files.exception_evidence_document);
      }
      if (files.selection_evidence_document) {
        formData.append("selection_evidence_document", files.selection_evidence_document);
      }

      const token = getToken("ADMIN");
      const response = await fetch(`${ADMIN_API_BASE}/users`, {
        method: "POST",
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFormError(payload.error || (isAm ? "ርዕሰ መምህሩን መመዝገብ አልተቻለም።" : "Unable to register Principal."));
        if (payload.fieldErrors && typeof payload.fieldErrors === "object") setFieldErrors(payload.fieldErrors);
        if (Array.isArray(payload.failedRules)) setFailedRules(payload.failedRules);
        return;
      }
      onCreated(payload as PrincipalCreatedPayload);
    } catch {
      setFormError(isAm ? "የአውታረ መረብ ስህተት። እባክዎ እንደገና ይሞክሩ።" : "Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const err = (key: string) =>
    fieldErrors[key] ? <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors[key]}</p> : null;

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-4 space-y-5 text-sm">
      {failedRules.length > 0 && (
        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          <p className="font-semibold">{isAm ? "የብቃት መስፈርቶች አልተሟሉም" : "Eligibility requirements not met"}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
            {failedRules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Identity */}
      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <legend className="px-2 font-semibold">{isAm ? "የግል መረጃ" : "Personal & Identity"}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            {isAm ? "ስም *" : "First name *"}
            <input className={INPUT_CLASS} value={values.first_name} onChange={(e) => setField("first_name", e.target.value)} />
            {err("first_name")}
          </label>
          <label className="block">
            {isAm ? "የአባት ስም *" : "Middle name *"}
            <input className={INPUT_CLASS} value={values.middle_name} onChange={(e) => setField("middle_name", e.target.value)} />
            {err("middle_name")}
          </label>
          <label className="block">
            {isAm ? "የአያት ስም *" : "Last name *"}
            <input className={INPUT_CLASS} value={values.last_name} onChange={(e) => setField("last_name", e.target.value)} />
            {err("last_name")}
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            {isAm ? "ኢሜይል *" : "Email *"}
            <EmailAutocompleteInput className={INPUT_CLASS} value={values.email} onChange={(email) => setField("email", email)} />
            {err("email")}
          </label>
          <label className="block">
            {isAm ? "ስልክ ቁጥር *" : "Phone number *"}
            <input className={INPUT_CLASS} placeholder="+251911000000" value={values.phone_number} onChange={(e) => setField("phone_number", e.target.value)} />
            {err("phone_number")}
          </label>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {isAm
            ? "የርዕሰ መምህር መለያ (PRN-ዓመት-0001) ከምዝገባ በኋላ በስርዓቱ በራስ-ሰር ይፈጠራል።"
            : "Principal ID (PRN-YYYY-0001) is generated automatically by the server upon registration."}
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            {isAm ? "ጾታ *" : "Gender *"}
            <select required className={INPUT_CLASS} value={values.gender} onChange={(e) => setField("gender", e.target.value)}>
              <option value="">{isAm ? "ይምረጡ" : "Select"}</option>
              <option value="MALE">{isAm ? "ወንድ" : "Male"}</option>
              <option value="FEMALE">{isAm ? "ሴት" : "Female"}</option>
            </select>
            {err("gender")}
          </label>
          <label className="block">
            {isAm ? "የትውልድ ቀን *" : "Date of birth *"}
            <input
              type="date"
              required
              min={dobRange.min}
              max={dobRange.max}
              className={INPUT_CLASS}
              value={values.date_of_birth}
              onChange={(e) => setField("date_of_birth", e.target.value)}
            />
            {calculatedAge !== null && !dobAgeMessage && (
              <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">
                {isAm ? `የተሰላ ዕድሜ: ${calculatedAge} ዓመት` : `Calculated age: ${calculatedAge} years old`}
              </span>
            )}
            {dobAgeMessage && (
              <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">{dobAgeMessage}</span>
            )}
            {err("date_of_birth")}
          </label>
          <label className="block">
            {isAm ? "የስራ ልምድ (ዓመት) *" : "Experience (years) *"}
            <input type="number" min={0} max={policy.max_experience_years} className={INPUT_CLASS} value={values.experience_years} onChange={(e) => setField("experience_years", e.target.value)} />
            {err("experience_years")}
          </label>
        </div>
      </fieldset>

      {/* Degree & Rank */}
      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <legend className="px-2 font-semibold">{isAm ? "ትምህርት እና የስራ ደረጃ" : "Degree & Career Rank"}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            {isAm ? "የማስተርስ ዲግሪ *" : "Master’s degree *"}
            <select className={INPUT_CLASS} value={values.degree_type} onChange={(e) => setField("degree_type", e.target.value)}>
              <option value="">{isAm ? "ይምረጡ" : "Select"}</option>
              <option value="MASTER_SCHOOL_LEADERSHIP">{isAm ? "በትምህርት ቤት አመራር ማስተርስ" : "Master’s in school leadership"}</option>
              <option value="MASTER_TEACHING_FIELD">{isAm ? "በማስተማር ዘርፍ ማስተርስ (+ ቃል ኪዳን)" : "Master’s in a teaching field (+ commitment)"}</option>
            </select>
            {err("degree_type")}
          </label>
          <label className="block">
            {isAm ? "የስራ ደረጃ *" : "Career rank *"}
            <select className={INPUT_CLASS} value={values.career_rank} onChange={(e) => setField("career_rank", e.target.value)}>
              <option value="">{isAm ? "ይምረጡ" : "Select"}</option>
              <option value="SENIOR_LEAD_TEACHER">{isAm ? "ከፍተኛ መሪ መምህር" : "Senior Lead Teacher"}</option>
              <option value="ASSOCIATE_LEAD_TEACHER">{isAm ? "ተባባሪ መሪ መምህር (ልዩ ሁኔታ)" : "Associate Lead Teacher (exception only)"}</option>
            </select>
            {err("career_rank")}
          </label>
        </div>

        {values.degree_type === "MASTER_TEACHING_FIELD" && (
          <div className="grid gap-3 rounded-lg bg-amber-50/70 p-3 dark:bg-amber-950/20 sm:grid-cols-2">
            <label className="flex items-start gap-2 sm:col-span-2">
              <input
                type="checkbox"
                className="mt-1"
                checked={values.leadership_commitment_signed}
                onChange={(e) => setField("leadership_commitment_signed", e.target.checked)}
              />
              <span>{isAm ? "የአመራር ስልጠና ለማጠናቀቅ የተፈረመ ቃል ኪዳን አለ" : "Signed commitment to complete leadership training is attached"}</span>
            </label>
            {err("leadership_commitment_signed")}
            <label className="block">
              {isAm ? "የማጠናቀቂያ ዒላማ ቀን *" : "Training target date *"}
              <input type="date" className={INPUT_CLASS} value={values.leadership_commitment_target_date} onChange={(e) => setField("leadership_commitment_target_date", e.target.value)} />
              {err("leadership_commitment_target_date")}
            </label>
            <label className="block">
              {isAm ? "የቃል ኪዳን ሰነድ (PDF/JPG/PNG) *" : "Commitment document (PDF/JPG/PNG) *"}
              <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="mt-1 block w-full text-xs" onChange={(e) => setFiles((f) => ({ ...f, leadership_commitment_document: e.target.files?.[0] || null }))} />
              {err("leadership_commitment_document")}
            </label>
          </div>
        )}

        {values.career_rank === "ASSOCIATE_LEAD_TEACHER" && (
          <div className="grid gap-3 rounded-lg bg-amber-50/70 p-3 dark:bg-amber-950/20 sm:grid-cols-2">
            <label className="block">
              {isAm ? "ልዩ ሁኔታ አካባቢ አይነት *" : "Qualifying area type *"}
              <select className={INPUT_CLASS} value={values.exception_area_type} onChange={(e) => setField("exception_area_type", e.target.value)}>
                <option value="">{isAm ? "ይምረጡ" : "Select"}</option>
                <option value="UNDER_RESOURCED">{isAm ? "ዝቅተኛ ሀብት ያለው" : "Under-resourced"}</option>
                <option value="REMOTE">{isAm ? "ሩቅ አካባቢ" : "Remote"}</option>
                <option value="PASTORALIST">{isAm ? "አርብቶ አደር" : "Pastoralist"}</option>
                <option value="SPECIAL_SUPPORT">{isAm ? "ልዩ ድጋፍ የሚያስፈልገው" : "Special-support"}</option>
              </select>
              {err("exception_area_type")}
            </label>
            <label className="block">
              {isAm ? "የማስረጃ ሰነድ (PDF/JPG/PNG) *" : "Evidence document (PDF/JPG/PNG) *"}
              <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="mt-1 block w-full text-xs" onChange={(e) => setFiles((f) => ({ ...f, exception_evidence_document: e.target.files?.[0] || null }))} />
              {err("exception_evidence_document")}
            </label>
            <label className="block sm:col-span-2">
              {isAm ? "የጽሑፍ ማብራሪያ *" : "Written justification *"}
              <textarea rows={2} className={INPUT_CLASS} value={values.exception_justification} onChange={(e) => setField("exception_justification", e.target.value)} />
              {err("exception_justification")}
            </label>
          </div>
        )}
      </fieldset>

      {/* Appraisals */}
      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <legend className="px-2 font-semibold">
          {isAm ? "4 ተከታታይ ሴሚስተር ግምገማዎች" : "4 Consecutive Semester Appraisals"} (≥ {policy.minimum_appraisal_average}%)
        </legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {appraisals.map((row, idx) => (
            <div key={idx} className="space-y-1 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
              <label className="block text-xs font-medium">
                {isAm ? "ሴሚስተር" : "Semester"} #{idx + 1}
                <input
                  className={INPUT_CLASS}
                  placeholder="2025-S1"
                  value={row.semester}
                  onChange={(e) => setAppraisals((prev) => prev.map((item, i) => (i === idx ? { ...item, semester: e.target.value } : item)))}
                />
                {err(`appraisal_${idx}_semester`)}
              </label>
              <label className="block text-xs font-medium">
                {isAm ? "ውጤት (0–100)" : "Score (0–100)"}
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  className={INPUT_CLASS}
                  value={row.score}
                  onChange={(e) => setAppraisals((prev) => prev.map((item, i) => (i === idx ? { ...item, score: e.target.value } : item)))}
                />
                {err(`appraisal_${idx}_score`)}
              </label>
            </div>
          ))}
        </div>
        {appraisalAverage !== null && (
          <p className={`text-xs font-semibold ${appraisalAverage >= policy.minimum_appraisal_average ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}`}>
            {isAm ? "አማካይ ግምገማ" : "Calculated appraisal average"}: {appraisalAverage}%
          </p>
        )}
        {err("appraisal_semesters")}
      </fieldset>

      {/* Assessment & Selection */}
      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <legend className="px-2 font-semibold">{isAm ? "ፈተና፣ ምርጫ እና የስራ ዘመን" : "Assessment, Selection & Term"}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            {isAm ? `የቴክኒክና ባህሪ ፈተና * (≥ ${policy.minimum_test_score}%)` : `Test score * (≥ ${policy.minimum_test_score}%)`}
            <input type="number" step="0.01" min={0} max={100} className={INPUT_CLASS} value={values.test_score} onChange={(e) => setField("test_score", e.target.value)} />
            {err("test_score")}
          </label>
          <label className="block">
            {isAm ? "የማሻሻያ እቅድ (0–100) *" : "Improvement plan (0–100) *"}
            <input type="number" step="0.01" min={0} max={100} className={INPUT_CLASS} value={values.improvement_plan_score} onChange={(e) => setField("improvement_plan_score", e.target.value)} />
            {err("improvement_plan_score")}
          </label>
          <label className="block">
            {isAm ? "አቀራረብና ቃለ መጠይቅ (0–100) *" : "Presentation & interview (0–100) *"}
            <input type="number" step="0.01" min={0} max={100} className={INPUT_CLASS} value={values.interview_score} onChange={(e) => setField("interview_score", e.target.value)} />
            {err("interview_score")}
          </label>
        </div>
        {finalScore !== null && (
          <p className={`text-xs font-semibold ${finalScore >= policy.minimum_final_score ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}`}>
            {isAm ? "የመጨረሻ ነጥብ" : "Estimated final score"}: {finalScore} / 100 (≥ {policy.minimum_final_score})
          </p>
        )}
        {err("final_score")}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            {isAm ? "የምርጫ ማጣቀሻ ቁጥር *" : "Selection reference *"}
            <input className={INPUT_CLASS} placeholder="SEL-2026-001" value={values.selection_reference} onChange={(e) => setField("selection_reference", e.target.value)} />
            {err("selection_reference")}
          </label>
          <label className="block">
            {isAm ? "የምርጫ ማስረጃ (አማራጭ PDF/JPG/PNG)" : "Selection evidence (optional PDF/JPG/PNG)"}
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="mt-1 block w-full text-xs" onChange={(e) => setFiles((f) => ({ ...f, selection_evidence_document: e.target.files?.[0] || null }))} />
            {err("selection_evidence_document")}
          </label>
        </div>

        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={values.is_top_ranked_confirmed}
            onChange={(e) => setField("is_top_ranked_confirmed", e.target.checked)}
          />
          <span>{isAm ? "እጩው ከፍተኛ ውጤት ያመጣ/ች መሆኑን አረጋግጣለሁ *" : "I confirm the candidate is the top-ranked scorer *"}</span>
        </label>
        {err("is_top_ranked_confirmed")}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            {isAm ? "የሹመት ቀን *" : "Appointment date *"}
            <input type="date" className={INPUT_CLASS} value={values.appointment_date} onChange={(e) => setField("appointment_date", e.target.value)} />
            {termEndDate && (
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                {isAm ? "የስራ ዘመን ማብቂያ" : "Term end date"}: {termEndDate} ({policy.term_years} {isAm ? "ዓመት" : "years"})
              </span>
            )}
            {err("appointment_date")}
          </label>
          <label className="block">
            {isAm ? "የቀድሞ የማስተማር ደረጃ" : "Previous teaching grade"}
            <input className={INPUT_CLASS} value={values.previous_teaching_grade} onChange={(e) => setField("previous_teaching_grade", e.target.value)} />
          </label>
          <label className="block">
            {isAm ? "የቀድሞ ጥቅማጥቅሞች" : "Previous benefits"}
            <input className={INPUT_CLASS} value={values.previous_benefits} onChange={(e) => setField("previous_benefits", e.target.value)} />
          </label>
        </div>
      </fieldset>

      {formError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{formError}</p>}

      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-4 py-2 dark:border-slate-600">
          {isAm ? "ዝጋ" : "Cancel"}
        </button>
        <button type="submit" disabled={submitting} className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-50">
          {submitting ? (isAm ? "በመመዝገብ ላይ..." : "Registering...") : isAm ? "ርዕሰ መምህር መዝግብ" : "Register Principal"}
        </button>
      </div>
    </form>
  );
}
