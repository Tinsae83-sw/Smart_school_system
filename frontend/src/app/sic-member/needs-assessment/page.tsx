"use client";

import { useEffect, useMemo, useState } from "react";
import { sicFetch } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { sicMemberTranslations } from "@/translations/sic-member";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type AssessmentQuestion = {
  id?: number;
  type?: string;
  question_type?: string;
  question?: string;
  text?: string;
  options?: string[];
};

type AssessmentAnswer = {
  question_id?: number;
  answer?: any;
};

type AssessmentResponse = {
  response_id: number;
  assessment_id: number;
  respondent_type?: string;
  respondent_id?: number | null;
  answers?: AssessmentAnswer[];
  submitted_anonymously?: boolean;
  submitted_at: string;
};

type NeedsAssessment = {
  assessment_id: number;
  assessment_name: string;
  academic_year: string;
  assessment_type: string;
  questions: AssessmentQuestion[] | any;
  target_audience: string;
  created_by?: number;
  status: string;
  created_at: string;
  responses: AssessmentResponse[];
};

type SelfAssessment = {
  assessment_id: number;
  academic_year: string;
  strengths: any;
  weaknesses: any;
  opportunities: any;
  threats: any;
  priority_areas: any;
  conducted_by?: number;
  conducted_at: string;
  approved_by?: number | null;
  approved_at?: string | null;
};

type NormalizedQuestion = {
  id: number;
  type: string;
  text: string;
  options: string[];
};

const QUESTION_TYPE_MAP: Record<string, "TEXT" | "RATING" | "MULTIPLE_CHOICE" | "YES_NO"> = {
  open: "TEXT",
  text: "TEXT",
  rating: "RATING",
  scale: "RATING",
  multiple_choice: "MULTIPLE_CHOICE",
  multiplechoice: "MULTIPLE_CHOICE",
  choice: "MULTIPLE_CHOICE",
  yes_no: "YES_NO",
  yesno: "YES_NO",
};

const TYPE_TO_DB: Record<string, string> = {
  TEXT: "open",
  RATING: "rating",
  MULTIPLE_CHOICE: "multiple_choice",
  YES_NO: "yes_no",
};

function normalizeQuestions(raw: any): NormalizedQuestion[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((q: any, idx: number) => {
    const rawType = String(q?.type || q?.question_type || "open").toLowerCase();
    return {
      id: typeof q?.id === "number" ? q.id : idx + 1,
      type: QUESTION_TYPE_MAP[rawType] || "TEXT",
      text: String(q?.question ?? q?.text ?? ""),
      options: Array.isArray(q?.options) ? q.options.map(String) : [],
    };
  });
}

function normalizeList(raw: any): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (item == null) return "";
        if (typeof item === "string" || typeof item === "number") return String(item);
        const obj = item as Record<string, any>;
        return String(obj.text ?? obj.name ?? obj.description ?? obj.area ?? JSON.stringify(item));
      })
      .filter(Boolean);
  }
  if (typeof raw === "string" && raw.trim()) return [raw];
  return [];
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

function StatusBadge({ status, labels }: { status: string; labels: Record<string, string> }) {
  const key = status?.toUpperCase();
  const styles: Record<string, string> = {
    ACTIVE: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-emerald-200 dark:ring-emerald-500/30",
    DRAFT: "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-amber-200 dark:ring-amber-500/30",
    CLOSED: "bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 ring-slate-200 dark:ring-slate-600",
    COMPLETED: "bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 ring-sky-200 dark:ring-sky-500/30",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${styles[key] || styles.CLOSED}`}>
      {labels[key] || status}
    </span>
  );
}

function TypeBadge({ type, names }: { type: string; names: Record<string, string> }) {
  const key = type?.toUpperCase();
  const styles: Record<string, string> = {
    ACADEMIC: "bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 ring-violet-200 dark:ring-violet-500/30",
    INFRASTRUCTURE: "bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-300 ring-orange-200 dark:ring-orange-500/30",
    FINANCIAL: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-emerald-200 dark:ring-emerald-500/30",
    COMMUNITY: "bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 ring-sky-200 dark:ring-sky-500/30",
    SCHOOL_SELF: "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 ring-rose-200 dark:ring-rose-500/30",
    GENERAL: "bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 ring-slate-200 dark:ring-slate-600",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${styles[key] || styles.GENERAL}`}>
      {names[key] || type}
    </span>
  );
}

function AudienceBadge({ audience, names }: { audience: string; names: Record<string, string> }) {
  const key = audience?.toUpperCase();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-700/60 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300 ring-1 ring-inset ring-slate-200 dark:ring-slate-600">
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
      </svg>
      {names[key] || audience}
    </span>
  );
}

function QuestionTypeChip({ typeKey, names }: { typeKey: string; names: Record<string, string> }) {
  return (
    <span className="rounded-md bg-slate-100 dark:bg-slate-700/70 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
      {names[typeKey] || typeKey}
    </span>
  );
}

export default function NeedsAssessmentPage() {
  const { language } = useLanguage();
  const t = sicMemberTranslations[language === "am" ? "am" : "en"];
  const na = t.needsAssessment;
  const [assessments, setAssessments] = useState<NeedsAssessment[]>([]);
  const [selfAssessment, setSelfAssessment] = useState<SelfAssessment | null>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [activeTab, setActiveTab] = useState<"assessments" | "self">("assessments");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);

  const [newAssessment, setNewAssessment] = useState<{
    assessment_name: string;
    academic_year: string;
    assessment_type: string;
    questions: Array<{ question: string; question_type: string; options: string[] }>;
    target_audience: string;
  }>({
    assessment_name: "",
    academic_year: "2024/2025",
    assessment_type: "GENERAL",
    questions: [],
    target_audience: "ALL"
  });
  const [assessmentErrors, setAssessmentErrors] = useState<Record<string, string>>({});

  const stats = useMemo(() => {
    const total = assessments.length;
    const active = assessments.filter((a) => a.status === "ACTIVE").length;
    const responses = assessments.reduce((sum, a) => sum + (a.responses?.length || 0), 0);
    const questions = assessments.reduce((sum, a) => sum + normalizeQuestions(a.questions).length, 0);
    return { total, active, responses, questions };
  }, [assessments]);

  const swot = useMemo(() => {
    if (!selfAssessment) return null;
    return {
      strengths: normalizeList(selfAssessment.strengths),
      weaknesses: normalizeList(selfAssessment.weaknesses),
      opportunities: normalizeList(selfAssessment.opportunities),
      threats: normalizeList(selfAssessment.threats),
      priorityAreas: normalizeList(selfAssessment.priority_areas),
    };
  }, [selfAssessment]);

  async function fetchData() {
    setLoading(true);
    try {
      const [assessmentsRes, selfRes] = await Promise.all([
        sicFetch(`/needs-assessments`),
        sicFetch(`/self-assessment`)
      ]);

      if (assessmentsRes.ok) {
        const data = await assessmentsRes.json();
        setAssessments(Array.isArray(data) ? data : []);
      }

      if (selfRes.ok) {
        const data = await selfRes.json();
        if (data.assessment_id) {
          setSelfAssessment(data);
        }
      }
    } catch (error) {
      console.error("Error fetching needs assessment data:", error);
      setStatusMessage(na.loadError);
      setStatusIsError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const rules: ValidationRules = {
      assessment_name: [v.required("Assessment name"), v.maxLength(150, "Assessment name")],
      academic_year: [v.required("Academic year"), v.maxLength(20, "Academic year")],
      assessment_type: [v.enum(["GENERAL", "SCHOOL_SELF", "ACADEMIC", "INFRASTRUCTURE", "FINANCIAL", "COMMUNITY"], "Assessment type")],
      target_audience: [v.enum(["ALL", "STUDENTS", "TEACHERS", "PARENTS", "STAFF", "COMMUNITY"], "Target audience")],
      questions: [
        (value) => {
          const qs = Array.isArray(value) ? value as Array<{ question?: string; question_type?: string; options?: string[] }> : [];
          const filled = qs.filter((q) => (q.question ?? "").trim());
          if (filled.length === 0) return "Add at least one question.";
          const badChoice = filled.find(
            (q) => q.question_type === "MULTIPLE_CHOICE" && (q.options ?? []).filter((o) => o.trim()).length < 2
          );
          if (badChoice) return "Multiple-choice questions need at least two options.";
          return null;
        },
      ],
    };
    const { isValid, errors } = validateForm(newAssessment, rules);
    if (!isValid) {
      setAssessmentErrors(errors);
      return;
    }
    setAssessmentErrors({});
    try {
      const payload = {
        ...newAssessment,
        questions: newAssessment.questions
          .filter((q) => q.question.trim())
          .map((q, idx) => ({
            id: idx + 1,
            type: TYPE_TO_DB[q.question_type] || "open",
            question: q.question.trim(),
            ...(q.question_type === "MULTIPLE_CHOICE" && q.options.length
              ? { options: q.options.filter((o) => o.trim()) }
              : {}),
          })),
      };

      const res = await sicFetch(`/needs-assessments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        setShowForm(false);
        setAssessmentErrors({});
        setNewAssessment({
          assessment_name: "",
          academic_year: "2024/2025",
          assessment_type: "GENERAL",
          questions: [],
          target_audience: "ALL"
        });
        setStatusMessage(na.successMessage);
        setStatusIsError(false);
        fetchData();
        setTimeout(() => setStatusMessage(null), 3000);
      } else {
        setStatusMessage(na.createFail);
        setStatusIsError(true);
      }
    } catch (error) {
      console.error("Error creating needs assessment:", error);
      setStatusMessage(na.createError);
      setStatusIsError(true);
    }
  }

  function addQuestion() {
    setNewAssessment(prev => ({
      ...prev,
      questions: [
        ...prev.questions,
        { question: "", question_type: "TEXT", options: [] }
      ]
    }));
  }

  function updateQuestion(index: number, field: string, value: any) {
    setNewAssessment(prev => ({
      ...prev,
      questions: prev.questions.map((q, i) =>
        i === index ? { ...q, [field]: value } : q
      )
    }));
  }

  function updateOption(qIndex: number, oIndex: number, value: string) {
    setNewAssessment(prev => ({
      ...prev,
      questions: prev.questions.map((q, i) =>
        i === qIndex
          ? { ...q, options: q.options.map((o, j) => (j === oIndex ? value : o)) }
          : q
      )
    }));
  }

  function addOption(qIndex: number) {
    setNewAssessment(prev => ({
      ...prev,
      questions: prev.questions.map((q, i) =>
        i === qIndex ? { ...q, options: [...q.options, ""] } : q
      )
    }));
  }

  function removeOption(qIndex: number, oIndex: number) {
    setNewAssessment(prev => ({
      ...prev,
      questions: prev.questions.map((q, i) =>
        i === qIndex ? { ...q, options: q.options.filter((_, j) => j !== oIndex) } : q
      )
    }));
  }

  function removeQuestion(index: number) {
    setNewAssessment(prev => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== index)
    }));
  }

  function answersFor(assessment: NeedsAssessment, questionId: number): any[] {
    return (assessment.responses || [])
      .flatMap((r) => r.answers || [])
      .filter((a) => a.question_id === questionId)
      .map((a) => a.answer);
  }

  function questionSummary(assessment: NeedsAssessment, q: NormalizedQuestion) {
    const answers = answersFor(assessment, q.id);
    if (q.type === "RATING") {
      const nums = answers.map(Number).filter((n) => !Number.isNaN(n));
      const avg = nums.length ? nums.reduce((s, n) => s + n, 0) / nums.length : null;
      return { kind: "rating" as const, avg, count: nums.length };
    }
    if (q.type === "YES_NO") {
      const yes = answers.filter((a) => String(a).toLowerCase() === "yes").length;
      const no = answers.filter((a) => String(a).toLowerCase() === "no").length;
      return { kind: "yesno" as const, yes, no, other: answers.length - yes - no };
    }
    if (q.type === "MULTIPLE_CHOICE") {
      const counts = new Map<string, number>();
      answers.forEach((a) => {
        const key = String(a);
        counts.set(key, (counts.get(key) || 0) + 1);
      });
      return { kind: "choice" as const, counts: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5) };
    }
    const texts = answers.map((a) => String(a)).filter((s) => s.trim());
    return { kind: "text" as const, samples: texts.slice(0, 3), total: texts.length };
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-teal-200 border-t-teal-600" />
          <div className="text-sm text-slate-500 dark:text-slate-400">{na.loading}</div>
        </div>
      </div>
    );
  }

  const respondentCounts = (a: NeedsAssessment) => {
    const map = new Map<string, number>();
    (a.responses || []).forEach((r) => {
      const key = r.respondent_type || "UNKNOWN";
      map.set(key, (map.get(key) || 0) + 1);
    });
    return [...map.entries()];
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-700 via-navy-600 to-teal-700 p-6 sm:p-8 text-white shadow-lg">
        <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-20 right-24 h-48 w-48 rounded-full bg-teal-400/20 blur-2xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur">
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
              </svg>
              {t.nav.needsAssessment}
            </div>
            <h1 className="text-2xl font-bold sm:text-3xl">{na.title}</h1>
            <p className="mt-1 text-sm text-white/80">{na.subtitle}</p>
          </div>
          {activeTab === "assessments" && (
            <button
              onClick={() => setShowForm(!showForm)}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold shadow-md transition ${
                showForm
                  ? "bg-white/15 text-white ring-1 ring-white/30 hover:bg-white/25"
                  : "bg-white text-navy-700 hover:bg-teal-50"
              }`}
            >
              {showForm ? (
                t.common.cancel
              ) : (
                <>
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                  {na.newAssessment}
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
          !statusIsError
            ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300"
            : "border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300"
        }`}>
          {statusMessage}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: na.statTotal,
            value: stats.total,
            icon: (
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
            ),
            tone: "bg-navy-50 dark:bg-navy-500/10 text-navy-600 dark:text-navy-300",
          },
          {
            label: na.statActive,
            value: stats.active,
            icon: (
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            ),
            tone: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
          },
          {
            label: na.statResponses,
            value: stats.responses,
            icon: (
              <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 01-.825-.242m9.345-8.334a2.126 2.126 0 00-.476-.095 48.64 48.64 0 00-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0011.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155" />
            ),
            tone: "bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-300",
          },
          {
            label: na.statQuestions,
            value: stats.questions,
            icon: (
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z" />
            ),
            tone: "bg-violet-50 dark:bg-violet-500/10 text-violet-600 dark:text-violet-300",
          },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
            <div className={`mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl ${s.tone}`}>
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                {s.icon}
              </svg>
            </div>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{s.value}</p>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-2xl bg-slate-100 dark:bg-slate-800 p-1 ring-1 ring-slate-200 dark:ring-slate-700">
        {([
          { key: "assessments" as const, label: na.tabAssessments, count: stats.total },
          { key: "self" as const, label: na.tabSelf, count: selfAssessment ? 1 : 0 },
        ]).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === tab.key
                ? "bg-white dark:bg-slate-700 text-navy-700 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            }`}
          >
            {tab.label}
            <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
              activeTab === tab.key ? "bg-teal-100 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300" : "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
            }`}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {activeTab === "assessments" && (
        <div className="space-y-6">
          {showForm && (
            <form onSubmit={handleSubmit} className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-6 shadow-sm">
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-300">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">{na.createNewAssessment}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{na.formHint}</p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{na.assessmentName}</label>
                  <input
                    type="text"
                    value={newAssessment.assessment_name}
                    onChange={(e) => setNewAssessment(prev => ({ ...prev, assessment_name: e.target.value }))}
                    placeholder={na.assessmentNamePlaceholder}
                    className={`w-full rounded-xl border bg-white dark:bg-slate-700/60 px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 ${assessmentErrors.assessment_name ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-teal-500"}`}
                    required
                  />
                  {assessmentErrors.assessment_name && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{assessmentErrors.assessment_name}</p>}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{t.common.academicYear}</label>
                    <input
                      type="text"
                      value={newAssessment.academic_year}
                      onChange={(e) => setNewAssessment(prev => ({ ...prev, academic_year: e.target.value }))}
                      className={`w-full rounded-xl border bg-white dark:bg-slate-700/60 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${assessmentErrors.academic_year ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-teal-500"}`}
                    />
                    {assessmentErrors.academic_year && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{assessmentErrors.academic_year}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{na.assessmentType}</label>
                    <select
                      value={newAssessment.assessment_type}
                      onChange={(e) => setNewAssessment(prev => ({ ...prev, assessment_type: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700/60 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      <option value="GENERAL">{na.assessmentTypeNames.GENERAL}</option>
                      <option value="SCHOOL_SELF">{na.assessmentTypeNames.SCHOOL_SELF}</option>
                      <option value="ACADEMIC">{na.assessmentTypeNames.ACADEMIC}</option>
                      <option value="INFRASTRUCTURE">{na.assessmentTypeNames.INFRASTRUCTURE}</option>
                      <option value="FINANCIAL">{na.assessmentTypeNames.FINANCIAL}</option>
                      <option value="COMMUNITY">{na.assessmentTypeNames.COMMUNITY}</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{na.targetAudience}</label>
                  <select
                    value={newAssessment.target_audience}
                    onChange={(e) => setNewAssessment(prev => ({ ...prev, target_audience: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700/60 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="ALL">{na.audienceNames.ALL}</option>
                    <option value="STUDENTS">{na.audienceNames.STUDENTS}</option>
                    <option value="TEACHERS">{na.audienceNames.TEACHERS}</option>
                    <option value="PARENTS">{na.audienceNames.PARENTS}</option>
                    <option value="STAFF">{na.audienceNames.STAFF}</option>
                    <option value="COMMUNITY">{na.audienceNames.COMMUNITY}</option>
                  </select>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300">{na.questions}</label>
                    <button
                      type="button"
                      onClick={addQuestion}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-50 dark:bg-teal-500/10 px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-500/20 transition"
                    >
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                      </svg>
                      {na.addQuestion}
                    </button>
                  </div>

                  {newAssessment.questions.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-600 p-4 text-center text-sm text-slate-400 dark:text-slate-500">
                      {na.noQuestionsYet}
                    </div>
                  )}
                  {assessmentErrors.questions && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{assessmentErrors.questions}</p>}

                  <div className="space-y-3">
                    {newAssessment.questions.map((q, index) => (
                      <div key={index} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40 p-4">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                            {na.questionNumber.replace("{n}", String(index + 1))}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeQuestion(index)}
                            className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition"
                          >
                            {na.remove}
                          </button>
                        </div>
                        <input
                          type="text"
                          placeholder={na.questionTextPlaceholder}
                          value={q.question}
                          onChange={(e) => updateQuestion(index, "question", e.target.value)}
                          className="mb-2 w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                        <select
                          value={q.question_type}
                          onChange={(e) => updateQuestion(index, "question_type", e.target.value)}
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        >
                          <option value="TEXT">{na.questionTypeNames.TEXT}</option>
                          <option value="RATING">{na.questionTypeNames.RATING}</option>
                          <option value="MULTIPLE_CHOICE">{na.questionTypeNames.MULTIPLE_CHOICE}</option>
                          <option value="YES_NO">{na.questionTypeNames.YES_NO}</option>
                        </select>

                        {q.question_type === "MULTIPLE_CHOICE" && (
                          <div className="mt-3 space-y-2">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{na.optionsLabel}</p>
                            {q.options.map((opt, oIndex) => (
                              <div key={oIndex} className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) => updateOption(index, oIndex, e.target.value)}
                                  placeholder={`${na.optionPlaceholder} ${oIndex + 1}`}
                                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-1.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeOption(index, oIndex)}
                                  className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30"
                                >
                                  {na.remove}
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => addOption(index)}
                              className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300"
                            >
                              + {na.addOption}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={newAssessment.questions.filter((q) => q.question.trim()).length === 0}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                    {na.createAssessment}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="rounded-xl border border-slate-300 dark:border-slate-600 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                  >
                    {t.common.cancel}
                  </button>
                </div>
              </div>
            </form>
          )}

          {assessments.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-800/60 p-12 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-700/60 text-slate-400 dark:text-slate-500">
                <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{na.noAssessmentsTitle}</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{na.noAssessmentsMessage}</p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {assessments.map((assessment) => {
                const questions = normalizeQuestions(assessment.questions);
                const responses = assessment.responses || [];
                const expanded = expandedId === assessment.assessment_id;
                const respondents = respondentCounts(assessment);
                return (
                  <div
                    key={assessment.assessment_id}
                    className="group overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm transition hover:shadow-md"
                  >
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-navy-600 text-white shadow-sm">
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
                            </svg>
                          </div>
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">{assessment.assessment_name}</h3>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <TypeBadge type={assessment.assessment_type} names={na.assessmentTypeNames as Record<string, string>} />
                              <AudienceBadge audience={assessment.target_audience} names={na.audienceNames as Record<string, string>} />
                              <StatusBadge status={assessment.status} labels={t.common.statusNames as Record<string, string>} />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                          </svg>
                          {assessment.academic_year}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
                          </svg>
                          {na.questionsCount.replace("{count}", String(questions.length))}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-teal-600 dark:text-teal-400">
                          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 8.25H7.5a2.25 2.25 0 00-2.25 2.25v9a2.25 2.25 0 002.25 2.25h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25H15M9 12l3 3m0 0l3-3m-3 3V2.25" />
                          </svg>
                          {na.responsesCount.replace("{count}", String(responses.length))}
                        </span>
                      </div>

                      {responses.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {respondents.slice(0, 4).map(([type, count]) => (
                            <span key={type} className="rounded-full bg-slate-100 dark:bg-slate-700/60 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {(na.respondentNames as Record<string, string> | undefined)?.[type] || type} · {count}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => setExpandedId(expanded ? null : assessment.assessment_id)}
                      className="flex w-full items-center justify-between border-t border-slate-100 dark:border-slate-700/70 bg-slate-50/60 dark:bg-slate-800/60 px-5 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-slate-700/60"
                    >
                      <span>{expanded ? na.hideDetails : na.viewDetails}</span>
                      <svg className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                      </svg>
                    </button>

                    {expanded && (
                      <div className="border-t border-slate-100 dark:border-slate-700/70 px-5 py-4 space-y-4">
                        <div>
                          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{na.questions}</p>
                          <ol className="space-y-2">
                            {questions.map((q, i) => {
                              const summary = questionSummary(assessment, q);
                              return (
                                <li key={q.id} className="rounded-xl bg-slate-50 dark:bg-slate-700/40 p-3">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                                      <span className="mr-1.5 text-slate-400">{i + 1}.</span>
                                      {q.text || na.untitledQuestion}
                                    </p>
                                    <QuestionTypeChip typeKey={q.type} names={na.questionTypeNames as Record<string, string>} />
                                  </div>
                                  <div className="mt-2">
                                    {summary.kind === "rating" && (
                                      <div className="flex items-center gap-2">
                                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-600">
                                          <div
                                            className="h-full rounded-full bg-teal-500"
                                            style={{ width: `${summary.avg != null ? Math.min(100, (summary.avg / 5) * 100) : 0}%` }}
                                          />
                                        </div>
                                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                          {summary.avg != null ? `${summary.avg.toFixed(1)}/5` : na.noResponsesYet} · {summary.count}
                                        </span>
                                      </div>
                                    )}
                                    {summary.kind === "yesno" && (
                                      <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {na.yesCount.replace("{count}", String(summary.yes))} · {na.noCount.replace("{count}", String(summary.no))}
                                        {summary.other > 0 ? ` · +${summary.other}` : ""}
                                      </p>
                                    )}
                                    {summary.kind === "choice" && (
                                      <div className="space-y-1">
                                        {summary.counts.map(([label, count]) => (
                                          <div key={label} className="flex items-center gap-2 text-xs">
                                            <span className="w-24 truncate text-slate-500 dark:text-slate-400">{label}</span>
                                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-600">
                                              <div
                                                className="h-full rounded-full bg-violet-500"
                                                style={{ width: `${Math.min(100, (count / Math.max(1, answersFor(assessment, q.id).length)) * 100)}%` }}
                                              />
                                            </div>
                                            <span className="font-semibold text-slate-600 dark:text-slate-300">{count}</span>
                                          </div>
                                        ))}
                                        {summary.counts.length === 0 && <p className="text-xs text-slate-400">{na.noResponsesYet}</p>}
                                      </div>
                                    )}
                                    {summary.kind === "text" && (
                                      <div>
                                        {summary.samples.length === 0 ? (
                                          <p className="text-xs text-slate-400 dark:text-slate-500">{na.noResponsesYet}</p>
                                        ) : (
                                          <ul className="space-y-1">
                                            {summary.samples.map((s, i) => (
                                              <li key={i} className="truncate text-xs text-slate-600 dark:text-slate-300">“{s}”</li>
                                            ))}
                                          </ul>
                                        )}
                                        {summary.total > summary.samples.length && (
                                          <p className="mt-1 text-[11px] text-slate-400">{na.moreResponses.replace("{count}", String(summary.total - summary.samples.length))}</p>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        </div>

                        <div>
                          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{na.responsesTitle}</p>
                          {responses.length === 0 ? (
                            <p className="text-sm text-slate-400 dark:text-slate-500">{na.noResponsesMessage}</p>
                          ) : (
                            <ul className="space-y-2">
                              {[...responses]
                                .sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime())
                                .slice(0, 5)
                                .map((r) => (
                                  <li key={r.response_id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-700/60 bg-white dark:bg-slate-800 px-3 py-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-500/10 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                                        {(r.respondent_type || "?").slice(0, 2).toUpperCase()}
                                      </span>
                                      <div className="min-w-0">
                                        <p className="truncate text-xs font-medium text-slate-700 dark:text-slate-300">
                                          {(na.respondentNames as Record<string, string> | undefined)?.[r.respondent_type || ""] || r.respondent_type || na.anonymous}
                                          {r.submitted_anonymously ? ` · ${na.anonymous}` : ""}
                                        </p>
                                        <p className="text-[11px] text-slate-400">{formatDate(r.submitted_at)}</p>
                                      </div>
                                    </div>
                                    <span className="shrink-0 text-[11px] text-slate-400">{r.answers?.length || 0} {na.answersLabel}</span>
                                  </li>
                                ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "self" && (
        <div>
          {!selfAssessment || !swot ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-800/60 p-12 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-700/60 text-slate-400 dark:text-slate-500">
                <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{na.noSelfAssessmentTitle}</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{na.noSelfAssessmentMessage}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* SWOT grid */}
              <div className="grid gap-4 sm:grid-cols-2">
                {([
                  { key: "strengths" as const, title: na.strengths, icon: "M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z", card: "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-500/5", iconTone: "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300", dot: "bg-emerald-500" },
                  { key: "weaknesses" as const, title: na.weaknesses, icon: "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z", card: "border-amber-200 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/5", iconTone: "bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300", dot: "bg-amber-500" },
                  { key: "opportunities" as const, title: na.opportunities, icon: "M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941", card: "border-sky-200 dark:border-sky-500/30 bg-sky-50/60 dark:bg-sky-500/5", iconTone: "bg-sky-100 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300", dot: "bg-sky-500" },
                  { key: "threats" as const, title: na.threats, icon: "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z", card: "border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-500/5", iconTone: "bg-rose-100 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300", dot: "bg-rose-500" },
                ]).map((section) => {
                  const items = swot[section.key];
                  return (
                    <div key={section.key} className={`rounded-3xl border p-5 ${section.card}`}>
                      <div className="mb-3 flex items-center gap-2.5">
                        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${section.iconTone}`}>
                          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                            <path strokeLinecap="round" strokeLinejoin="round" d={section.icon} />
                          </svg>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{section.title}</h3>
                        <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold text-white ${section.dot}`}>
                          {items.length}
                        </span>
                      </div>
                      {items.length === 0 ? (
                        <p className="text-xs text-slate-400 dark:text-slate-500">{na.noneListed}</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {items.map((item, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                              <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${section.dot}`} />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Priority areas + meta */}
              <div className="grid gap-4 lg:grid-cols-3">
                <div className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm lg:col-span-2">
                  <div className="mb-3 flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-50 dark:bg-navy-500/10 text-navy-600 dark:text-navy-300">
                      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
                      </svg>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{na.priorityAreas}</h3>
                  </div>
                  {swot.priorityAreas.length === 0 ? (
                    <p className="text-sm text-slate-400 dark:text-slate-500">{na.noneListed}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {swot.priorityAreas.map((area, i) => (
                        <span key={i} className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 dark:bg-navy-500/10 px-3 py-1.5 text-xs font-semibold text-navy-700 dark:text-navy-300 ring-1 ring-inset ring-navy-200 dark:ring-navy-500/30">
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-navy-600 text-[10px] font-bold text-white">{i + 1}</span>
                          {area}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm">
                  <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">{na.assessmentDetails}</h3>
                  <dl className="space-y-2.5 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{t.common.academicYear}</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">{selfAssessment.academic_year}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{na.conductedAt}</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">{formatDate(selfAssessment.conducted_at)}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{na.approvedAt}</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">{selfAssessment.approved_at ? formatDate(selfAssessment.approved_at) : na.notApproved}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
