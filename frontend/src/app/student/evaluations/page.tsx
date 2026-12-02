"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useStudent } from "../StudentContext";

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

export default function StudentEvaluations() {
  const { authFetch } = useStudent();
  const [evaluations, setEvaluations] = useState<EvaluationLink[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const data = await authFetch("/api/student/evaluations");
        setEvaluations(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Error loading evaluations:", error);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  function getStatus(e: EvaluationLink) {
    if (e.used) return { label: "Submitted", className: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    if (new Date(e.expires_at) < new Date()) return { label: "Expired", className: "bg-slate-50 text-slate-600 border-slate-200" };
    return { label: "Pending", className: "bg-orange-50 text-orange-700 border-orange-200" };
  }

  const pending = evaluations.filter(e => !e.used && new Date(e.expires_at) >= new Date());
  const others = evaluations.filter(e => e.used || new Date(e.expires_at) < new Date());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Teacher Evaluations</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Evaluation forms assigned to you by your department head.
        </p>
      </div>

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
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">No evaluations yet</h3>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">When your department head assigns an evaluation, it will appear here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {pending.length > 0 && (
            <>
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Pending ({pending.length})</h2>
              {pending.map(e => (
                <EvaluationCard key={e.link_id} evaluation={e} />
              ))}
            </>
          )}
          {others.length > 0 && (
            <>
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 pt-2">History ({others.length})</h2>
              {others.map(e => (
                <EvaluationCard key={e.link_id} evaluation={e} />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function EvaluationCard({ evaluation: e }: { evaluation: EvaluationLink }) {
  const status = (() => {
    if (e.used) return { label: "Submitted", className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800" };
    if (new Date(e.expires_at) < new Date()) return { label: "Expired", className: "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600" };
    return { label: "Pending", className: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/20 dark:text-orange-400 dark:border-orange-800" };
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
          Teacher: <span className="font-medium">{e.teacher_name}</span>
        </p>
        <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
          Assigned {new Date(e.created_at).toLocaleDateString()}
          {canOpen && ` · Expires ${new Date(e.expires_at).toLocaleDateString()}`}
          {e.used && e.used_at && ` · Submitted ${new Date(e.used_at).toLocaleDateString()}`}
        </p>
      </div>
      {canOpen && (
        <Link
          href={`/student/evaluations/${e.token}`}
          className="inline-flex flex-shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition"
        >
          Open Form
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
          </svg>
        </Link>
      )}
    </div>
  );
}
