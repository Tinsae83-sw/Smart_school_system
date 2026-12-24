"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useStudent } from "../StudentContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { studentTranslations } from "@/translations/student";

type EvaluationLink = {
  link_id: number;
  token: string;
  teacher_name: string;
  form_title: string;
  form_type: string;
  expires_at: string;
  used: boolean;
  used_at?: string;
  created_at: string;
};

type ActiveForm = {
  form_id: number;
  title: string;
  description?: string;
  criteria?: any;
  created_by_name?: string;
  created_at: string;
  submitted_teacher_ids: number[];
};

type ClassTeacher = {
  teacher_id: number;
  name: string;
  subject_name?: string | null;
};

export default function StudentEvaluations() {
  const { authFetch } = useStudent();
  const { language } = useLanguage();
  const t = studentTranslations[language === "am" ? "am" : "en"].evaluations;
  const [evaluations, setEvaluations] = useState<EvaluationLink[]>([]);
  const [activeForms, setActiveForms] = useState<ActiveForm[]>([]);
  const [teachers, setTeachers] = useState<ClassTeacher[]>([]);
  const [selectedForm, setSelectedForm] = useState<ActiveForm | null>(null);
  const [formTeacherId, setFormTeacherId] = useState<number | 0>(0);
  const [formScores, setFormScores] = useState<Record<string, number>>({});
  const [formComments, setFormComments] = useState("");
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formMessage, setFormMessage] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [linksData, formsData, teachersData] = await Promise.all([
          authFetch("/api/student/evaluations"),
          authFetch("/api/student/evaluation-forms"),
          authFetch("/api/student/teachers"),
        ]);
        setEvaluations(Array.isArray(linksData) ? linksData : []);
        setActiveForms(Array.isArray(formsData) ? formsData : []);
        setTeachers(Array.isArray(teachersData) ? teachersData : []);
      } catch (error) {
        console.error("Error loading evaluations:", error);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  function openFormModal(form: ActiveForm) {
    setSelectedForm(form);
    setFormTeacherId(0);
    setFormScores({});
    setFormComments("");
    setFormMessage("");
  }

  function closeFormModal() {
    if (formSubmitting) return;
    setSelectedForm(null);
  }

  async function handleSubmitFormEvaluation() {
    if (!selectedForm || !formTeacherId) {
      setFormMessage(t.selectTeacherError);
      return;
    }
    setFormSubmitting(true);
    setFormMessage("");
    try {
      await authFetch(`/api/student/evaluation-forms/${selectedForm.form_id}/submit`, {
        method: "POST",
        body: JSON.stringify({
          teacher_id: formTeacherId,
          scores: formScores,
          comments: formComments,
        }),
      });
      setFormMessage(t.submitSuccess);
      setActiveForms(prev => prev.map(f =>
        f.form_id === selectedForm.form_id
          ? { ...f, submitted_teacher_ids: [...f.submitted_teacher_ids, formTeacherId] }
          : f
      ));
      setTimeout(() => setSelectedForm(null), 1200);
    } catch (error: any) {
      setFormMessage(error?.message || t.submitFailed);
    } finally {
      setFormSubmitting(false);
    }
  }

  const pending = evaluations.filter(e => !e.used && new Date(e.expires_at) >= new Date());
  const others = evaluations.filter(e => e.used || new Date(e.expires_at) < new Date());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.title}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {t.subtitle}
        </p>
      </div>

      {/* Department-activated evaluation forms */}
      {!loading && activeForms.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {t.availableForms} ({activeForms.length})
          </h2>
          {activeForms.map(form => {
            const remaining = teachers.filter(
              teacher => !form.submitted_teacher_ids.includes(teacher.teacher_id)
            );
            const allDone = remaining.length === 0;
            return (
              <div key={form.form_id} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-slate-900 dark:text-white">{form.title}</p>
                    <span className="rounded-full border px-2.5 py-0.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800">
                      {t.activeBadge}
                    </span>
                  </div>
                  {form.description && (
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{form.description}</p>
                  )}
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                    {form.created_by_name ? `${t.byLabel} ${form.created_by_name} · ` : ""}
                    {form.submitted_teacher_ids.length > 0
                      ? `${form.submitted_teacher_ids.length} ${t.teachersEvaluated}`
                      : t.notSubmittedYet}
                  </p>
                </div>
                <button
                  onClick={() => openFormModal(form)}
                  disabled={allDone || teachers.length === 0}
                  className="inline-flex flex-shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50"
                >
                  {allDone ? t.allEvaluated : t.evaluateTeacher}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-600 border-t-transparent" />
        </div>
      ) : evaluations.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-12 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-orange-50 dark:bg-orange-900/20">
            <svg className="w-8 h-8 text-orange-600 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{t.emptyTitle}</h3>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t.emptyText}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {pending.length > 0 && (
            <>
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t.pending} ({pending.length})</h2>
              {pending.map(e => (
                <EvaluationCard key={e.link_id} evaluation={e} />
              ))}
            </>
          )}
          {others.length > 0 && (
            <>
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 pt-2">{t.history} ({others.length})</h2>
              {others.map(e => (
                <EvaluationCard key={e.link_id} evaluation={e} />
              ))}
            </>
          )}
        </div>
      )}

      {/* Submit evaluation form modal */}
      {selectedForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={closeFormModal}>
          <div
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{selectedForm.title}</h3>
                {selectedForm.description && (
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{selectedForm.description}</p>
                )}
              </div>
              <button onClick={closeFormModal} disabled={formSubmitting} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {t.selectTeacher}
                </label>
                <select
                  value={formTeacherId}
                  onChange={e => setFormTeacherId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                >
                  <option value={0}>{t.chooseTeacher}</option>
                  {teachers
                    .filter(teacher => !selectedForm.submitted_teacher_ids.includes(teacher.teacher_id))
                    .map(teacher => (
                      <option key={teacher.teacher_id} value={teacher.teacher_id}>
                        {teacher.name}{teacher.subject_name ? ` — ${teacher.subject_name}` : ""}
                      </option>
                    ))}
                </select>
              </div>

              {(() => {
                const sections: any[] = Array.isArray(selectedForm.criteria?.sections)
                  ? selectedForm.criteria.sections
                  : [{ name: "", criteria: selectedForm.criteria?.criteria || selectedForm.criteria || [] }];
                return sections.map((section, sectionIdx) => {
                  const items: any[] = Array.isArray(section.criteria) ? section.criteria : [];
                  if (items.length === 0) return null;
                  return (
                    <div key={sectionIdx} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                      {section.name && <p className="mb-3 text-sm font-bold text-slate-800 dark:text-slate-100">{section.name}</p>}
                      <div className="space-y-3">
                        {items.map((item: any, itemIdx: number) => {
                          const key = `s${sectionIdx}i${itemIdx}`;
                          const label = item.label || item.name || item.title || `Criterion ${itemIdx + 1}`;
                          const max = Number(item.max || 5);
                          const value = formScores[key] ?? max;
                          return (
                            <div key={key} className="flex flex-col sm:flex-row sm:items-center gap-2">
                              <p className="flex-1 text-sm text-slate-700 dark:text-slate-200">{label}</p>
                              <select
                                value={value}
                                onChange={e => setFormScores(prev => ({ ...prev, [key]: Number(e.target.value) }))}
                                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1.5 text-sm"
                              >
                                {Array.from({ length: max }, (_, i) => i + 1).map(n => (
                                  <option key={n} value={n}>{n} / {max}</option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                });
              })()}

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {t.commentsLabel}
                </label>
                <textarea
                  value={formComments}
                  onChange={e => setFormComments(e.target.value)}
                  rows={3}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  placeholder={t.commentsPlaceholder}
                />
              </div>

              {formMessage && (
                <p className={`text-sm font-medium ${formMessage === t.submitSuccess ? "text-emerald-600" : "text-rose-600"}`}>
                  {formMessage}
                </p>
              )}

              <button
                onClick={handleSubmitFormEvaluation}
                disabled={formSubmitting || !formTeacherId}
                className="w-full rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50"
              >
                {formSubmitting ? t.submitting : t.submitEvaluation}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EvaluationCard({ evaluation: e }: { evaluation: EvaluationLink }) {
  const { language } = useLanguage();
  const t = studentTranslations[language === "am" ? "am" : "en"].evaluations;
  const status = (() => {
    if (e.used) return { label: t.statusSubmitted, className: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/20 dark:text-orange-400 dark:border-orange-800" };
    if (new Date(e.expires_at) < new Date()) return { label: t.statusExpired, className: "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600" };
    return { label: t.statusPending, className: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/20 dark:text-orange-400 dark:border-orange-800" };
  })();

  const canOpen = !e.used && new Date(e.expires_at) >= new Date();

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-900/20">
        <svg className="w-6 h-6 text-orange-600 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
        </svg>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-semibold text-slate-900 dark:text-white">{e.form_title}</p>
          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${status.className}`}>
            {status.label}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {t.teacherLabel}: <span className="font-medium">{e.teacher_name}</span>
        </p>
        <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
          {t.assigned} {new Date(e.created_at).toLocaleDateString()}
          {canOpen && ` · ${t.expires} ${new Date(e.expires_at).toLocaleDateString()}`}
          {e.used && e.used_at && ` · ${t.submittedOn} ${new Date(e.used_at).toLocaleDateString()}`}
        </p>
      </div>
      {canOpen && (
        <Link
          href={`/student/evaluations/${e.token}`}
          className="inline-flex flex-shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition"
        >
          {t.openForm}
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
          </svg>
        </Link>
      )}
    </div>
  );
}
