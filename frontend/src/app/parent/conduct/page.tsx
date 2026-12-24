"use client";

import { useEffect, useState } from "react";
import { useParent } from "../ParentContext";
import { MOCK_CONDUCT, MOCK_PEER_EVALUATIONS } from "../mockData";
import { useLanguage } from "@/contexts/LanguageContext";
import { parentTranslations } from "@/translations/parent";

export default function ConductPage() {
  const { selectedChildId, selectedChild, authFetch } = useParent();
  const { language } = useLanguage();
  const t = parentTranslations[language === "am" ? "am" : "en"];
  const co = t.conduct;
  const c = t.common;
  const [conduct, setConduct] = useState<any[]>([]);
  const [peerEvaluations, setPeerEvaluations] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<"conduct" | "peer">("conduct");

  useEffect(() => {
    if (!selectedChildId) return;
    loadConduct();
    loadPeerEvaluations();
  }, [selectedChildId]);

  async function loadConduct() {
    try {
      const data = await authFetch(`/api/parent/children/${selectedChildId}/conduct`);
      setConduct(data);
    } catch {
      setConduct(MOCK_CONDUCT);
    }
  }

  async function loadPeerEvaluations() {
    try {
      const data = await authFetch(`/api/parent/children/${selectedChildId}/peer-evaluations`);
      setPeerEvaluations(data);
    } catch {
      setPeerEvaluations(MOCK_PEER_EVALUATIONS);
    }
  }

  function getConductColor(grade: string): string {
    if (grade.startsWith("A")) return "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800";
    if (grade.startsWith("B")) return "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800";
    if (grade.startsWith("C")) return "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800";
    return "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{co.title}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {selectedChild?.full_name || c.student} &middot; {selectedChild?.class_name || ""}
        </p>
      </div>

      {/* Tab Toggle */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setActiveTab("conduct")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === "conduct" ? "bg-orange-600 text-white" : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700"
          }`}
        >
          {co.conductGrade}
        </button>
        <button
          onClick={() => setActiveTab("peer")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === "peer" ? "bg-orange-600 text-white" : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700"
          }`}
        >
          {co.peerEvaluations}
        </button>
      </div>

      {/* FR-P23: Conduct Grade */}
      {activeTab === "conduct" && (
        <div className="space-y-4">
          {conduct.length > 0 ? (
            conduct.map((record) => (
              <div key={`${record.student_id}-${record.class_id}`} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white">{record.student_name}</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{co.classId} {record.class_id}</p>
                  </div>
                  <div className={`rounded-xl px-4 py-2 sm:px-5 sm:py-3 text-xl sm:text-2xl font-bold border ${getConductColor(record.conduct)}`}>
                    {record.conduct}
                  </div>
                </div>
                {record.notes && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-700 p-4 mt-2">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">{co.teacherNotes}</p>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{record.notes}</p>
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 shadow-sm text-center">
              <svg className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-slate-500 dark:text-slate-400">{co.noConductRecords}</p>
            </div>
          )}
        </div>
      )}

      {/* FR-P24: Peer Evaluation Results */}
      {activeTab === "peer" && (
        <div className="space-y-4">
          {peerEvaluations.length > 0 ? (
            peerEvaluations.map((evaluation) => (
              <div key={evaluation.evaluation_id} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 dark:text-white break-words">{evaluation.title}</h3>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-1">
                      {evaluation.due_date && (
                        <span className="text-sm text-slate-500 dark:text-slate-400">
                          {co.due} {new Date(evaluation.due_date).toLocaleDateString()}
                        </span>
                      )}
                      <span className={`rounded-lg px-2 py-0.5 text-xs font-bold ${
                        evaluation.status === "OPEN" ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300" : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                      }`}>
                        {evaluation.status === "OPEN" ? c.open : evaluation.status === "CLOSED" ? c.closed : evaluation.status}
                      </span>
                    </div>
                  </div>
                  {evaluation.released ? (
                    <span className="flex-shrink-0 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-bold">{co.resultsReleased}</span>
                  ) : (
                    <span className="flex-shrink-0 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 px-3 py-1.5 text-xs font-bold">{co.pendingRelease}</span>
                  )}
                </div>

                {evaluation.questions && evaluation.questions.length > 0 && (
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">{co.evaluationCriteria}</p>
                    <div className="flex flex-wrap gap-2">
                      {evaluation.questions.map((q: string, i: number) => (
                        <span key={i} className="rounded-lg bg-slate-100 dark:bg-slate-700 px-3 py-1 text-xs text-slate-600 dark:text-slate-300">{q}</span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Show results only if released by teacher */}
                {evaluation.released && evaluation.results && evaluation.results.length > 0 ? (
                  <div className="mt-4">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">{co.peerFeedback}</p>
                    <div className="space-y-3">
                      {evaluation.results.map((result: any, i: number) => (
                        <div key={i} className="rounded-xl bg-slate-50 dark:bg-slate-700 p-3 sm:p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-slate-900 dark:text-white break-words">
                                {co.reviewBy} <span className="text-emerald-600 dark:text-emerald-400">{result.reviewer_name}</span>
                              </p>
                              {result.comments && (
                                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 break-words">&ldquo;{result.comments}&rdquo;</p>
                              )}
                            </div>
                            <div className="flex-shrink-0 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 px-3 py-2 text-center min-w-[60px]">
                              <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300">{result.score}</p>
                              <p className="text-xs text-emerald-600 dark:text-emerald-400">/10</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Average Score */}
                    <div className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-100 dark:border-emerald-800 p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">{co.averagePeerScore}</p>
                        <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
                          {(evaluation.results.reduce((sum: number, r: any) => sum + r.score, 0) / evaluation.results.length).toFixed(1)}/10
                        </p>
                      </div>
                    </div>
                  </div>
                ) : !evaluation.released ? (
                  <div className="mt-4 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-100 dark:border-amber-800 p-4 text-center">
                    <p className="text-sm text-amber-700 dark:text-amber-300">{co.resultsNotReleased}</p>
                  </div>
                ) : null}
              </div>
            ))
          ) : (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 shadow-sm text-center">
              <svg className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <p className="text-slate-500 dark:text-slate-400">{co.noPeerEvaluations}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
