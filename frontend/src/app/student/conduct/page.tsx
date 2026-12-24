"use client";

import { useEffect, useState } from "react";
import { useStudent } from "../StudentContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { studentTranslations } from "@/translations/student";
import { GraduationCap, Star, Award, TrendingUp, Calendar } from "lucide-react";
import { v, validateForm } from "@/lib/validation";

export default function StudentConduct() {
  const { authFetch } = useStudent();
  const { language } = useLanguage();
  const t = studentTranslations[language === "am" ? "am" : "en"].conduct;
  const [conduct, setConduct] = useState<any>(null);
  const [conductHistory, setConductHistory] = useState<any[]>([]);
  const [peerEvaluations, setPeerEvaluations] = useState<any[]>([]);
  const [selectedEvalId, setSelectedEvalId] = useState<number | null>(null);
  const [peerResults, setPeerResults] = useState<any>(null);
  const [reviewScore, setReviewScore] = useState(0);
  const [reviewComment, setReviewComment] = useState("");
  const [selectedRevieweeId, setSelectedRevieweeId] = useState<number | null>(null);
  const [classmates, setClassmates] = useState<any[]>([]);
  const [feedback, setFeedback] = useState("");
  const [reviewErrors, setReviewErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadConduct();
    loadConductHistory();
    loadPeerEvaluations();
    loadClassmates();
  }, []);

  async function loadConduct() {
    try {
      const data = await authFetch("/api/student/conduct");
      setConduct(data.length ? data[0] : null);
    } catch {
      setConduct(null);
    }
    setLoading(false);
  }

  async function loadConductHistory() {
    try {
      const data = await authFetch("/api/student/conduct/history");
      setConductHistory(data || []);
    } catch {
      setConductHistory([]);
    }
  }

  async function loadPeerEvaluations() {
    try {
      const data = await authFetch("/api/student/peer-evaluations");
      setPeerEvaluations(data);
      if (data.length && !selectedEvalId) {
        setSelectedEvalId(data[0].evaluation_id);
      }
    } catch {
      setPeerEvaluations([]);
    }
  }

  async function loadClassmates() {
    try {
      const data = await authFetch("/api/student/classmates");
      setClassmates(Array.isArray(data) ? data : []);
    } catch {
      setClassmates([]);
    }
  }

  async function loadPeerResults(evaluationId: number) {
    try {
      const data = await authFetch(`/api/student/peer-evaluations/${evaluationId}/results`);
      setPeerResults(data);
    } catch {
      setPeerResults(null);
    }
  }

  const selectedEval = peerEvaluations.find((e) => e.evaluation_id === selectedEvalId);

  async function handleSubmitReview() {
    if (!selectedEvalId) return;
    // Matches backend peer-evaluation submit rules: reviewee required, score 0-10, comments <= 2000
    const { isValid, errors } = validateForm(
      { reviewee_id: selectedRevieweeId, score: reviewScore, comments: reviewComment },
      {
        reviewee_id: [v.number({ label: "Peer", integer: true, min: 1, required: true })],
        score: [v.number({ label: "Score", min: 0, max: 10, required: true })],
        comments: [v.maxLength(2000, "Comments")],
      }
    );
    setReviewErrors(errors);
    if (!isValid) {
      setFeedback(errors.score || errors.reviewee_id || errors.comments || t.completeReview);
      return;
    }
    try {
      await authFetch(`/api/student/peer-evaluations/${selectedEvalId}/submit`, {
        method: "POST",
        body: JSON.stringify({
          reviewee_id: selectedRevieweeId,
          score: reviewScore,
          comments: reviewComment,
        }),
      });
      setFeedback(t.reviewSubmitted);
      setReviewErrors({});
      setReviewScore(0);
      setReviewComment("");
      setSelectedRevieweeId(null);
      loadPeerEvaluations();
    } catch (error) {
      setFeedback((error as Error).message);
    }
  }

  function getGradeColor(grade: string) {
    switch (grade) {
      case "A": return "bg-orange-100 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800";
      case "B": return "bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800";
      case "C": return "bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800";
      case "D": return "bg-orange-100 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800";
      case "F": return "bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800";
      default: return "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600";
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 dark:from-slate-900 to-slate-100 dark:to-slate-800">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-orange-500 dark:border-orange-400 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-600 dark:text-slate-400 font-medium">{t.loading}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <GraduationCap className="w-8 h-8 text-orange-600 dark:text-orange-400" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.title}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t.subtitle}</p>
        </div>
      </div>

      {feedback && (
        <div className={`rounded-2xl p-4 text-sm ${feedback === t.reviewSubmitted ? "bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 text-orange-800 dark:text-orange-300" : "bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300"}`}>
          {feedback}
        </div>
      )}

      {/* Current Conduct Grade */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <Award className="w-6 h-6 text-orange-600 dark:text-orange-400" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t.currentGrade}</h2>
        </div>
        {conduct ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-700 p-5 border border-slate-100 dark:border-slate-600">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">{t.gradeLabel}</p>
                <div className={`inline-flex items-center justify-center w-16 h-16 rounded-full text-2xl font-bold ${getGradeColor(conduct.conduct || "B")}`}>
                  {conduct.conduct || "N/A"}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-700 p-5 border border-slate-100 dark:border-slate-600">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">{t.ratingLabel}</p>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-6 h-6 ${
                        (conduct.rating || 4) >= star ? 'text-amber-400 fill-current' : 'text-slate-300 dark:text-slate-600'
                      }`}
                    />
                  ))}
                  <span className="ml-2 text-lg font-semibold text-slate-700 dark:text-slate-300">{conduct.rating || 4}/5</span>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-700 p-5 border border-slate-100 dark:border-slate-600">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">{t.termLabel}</p>
                <p className="text-lg font-semibold text-slate-900 dark:text-white">{t.termLabel} {conduct.term || "N/A"}</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-700 p-5 border border-slate-100 dark:border-slate-600">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">{t.academicYear}</p>
                <p className="text-lg font-semibold text-slate-900 dark:text-white">{conduct.academic_year || "N/A"}</p>
              </div>
            </div>
            {conduct.notes && (
              <div className="mt-4 rounded-xl bg-orange-50 dark:bg-orange-900/20 border border-orange-100 dark:border-orange-800 p-4">
                <p className="text-xs font-medium text-orange-600 dark:text-orange-400 uppercase tracking-wider mb-1">{t.teacherRemarks}</p>
                <p className="text-sm text-slate-700 dark:text-slate-300">{conduct.notes}</p>
              </div>
            )}
          </>
        ) : (
          <div className="text-center py-8">
            <Award className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.noGrade}</p>
          </div>
        )}
      </div>

      {/* Conduct History */}
      {conductHistory.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <TrendingUp className="w-6 h-6 text-orange-600 dark:text-orange-400" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t.history}</h2>
          </div>
          <div className="space-y-3">
            {conductHistory.map((history: any, index: number) => (
              <div key={index} className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-100 dark:border-slate-600 p-4">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold ${getGradeColor(history.grade || "B")}`}>
                    {history.grade || "N/A"}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.termLabel} {history.term} - {history.academic_year}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.gradedOn} {new Date(history.graded_at).toLocaleDateString()}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 ${
                        (history.rating || 4) >= star ? 'text-amber-400 fill-current' : 'text-slate-300 dark:text-slate-600'
                      }`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FR-S26, S27: Peer Evaluations */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{t.peerEvaluations}</h2>

        {peerEvaluations.length > 0 ? (
          <div className="space-y-4">
            {/* Evaluation Selector */}
            <div className="space-y-2">
              {peerEvaluations.map((evaluation) => (
                <button
                  key={evaluation.evaluation_id}
                  onClick={() => { setSelectedEvalId(evaluation.evaluation_id); setPeerResults(null); }}
                  className={`w-full text-left rounded-xl border px-4 py-3 transition ${
                    evaluation.evaluation_id === selectedEvalId
                      ? "border-orange-600 dark:border-orange-500 bg-orange-50 dark:bg-orange-900/20"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700"
                  }`}
                >
                  <p className="font-semibold text-slate-900 dark:text-white text-sm">{evaluation.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.due} {evaluation.due_date} &middot; {t.evalStatuses[evaluation.status as keyof typeof t.evalStatuses] || evaluation.status}</p>
                </button>
              ))}
            </div>

            {selectedEval && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-100 dark:border-slate-600 p-4 space-y-4">
                {/* FR-S26: Questions */}
                {selectedEval.questions && selectedEval.questions.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">{t.criteria}</p>
                    <ul className="list-disc list-inside text-sm text-slate-700 dark:text-slate-300 space-y-1">
                      {selectedEval.questions.map((q: string, i: number) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* FR-S27: Submit Review */}
                {selectedEval.status === "OPEN" && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-600 space-y-3">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t.evaluatePeer}</p>

                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{t.selectPeer}</label>
                      <select
                        value={selectedRevieweeId || ""}
                        onChange={(e) => setSelectedRevieweeId(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-white"
                      >
                        <option value="">{t.chooseClassmate}</option>
                        {classmates.map((c: any) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{t.scoreLabel}</label>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={reviewScore}
                        onChange={(e) => {
                          setReviewScore(Number(e.target.value));
                          setReviewErrors((prev) => ({ ...prev, score: "" }));
                        }}
                        className={`w-24 rounded-xl border px-4 py-2.5 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 ${
                          reviewErrors.score ? "border-red-500" : "border-slate-300 dark:border-slate-600"
                        }`}
                      />
                      {reviewErrors.score && (
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">{reviewErrors.score}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{t.commentsLabel}</label>
                      <textarea
                        value={reviewComment}
                        onChange={(e) => {
                          setReviewComment(e.target.value);
                          setReviewErrors((prev) => ({ ...prev, comments: "" }));
                        }}
                        rows={3}
                        className={`w-full rounded-xl border px-4 py-3 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 ${
                          reviewErrors.comments ? "border-red-500" : "border-slate-300 dark:border-slate-600"
                        }`}
                        placeholder={t.commentsPlaceholder}
                      />
                      {reviewErrors.comments && (
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">{reviewErrors.comments}</p>
                      )}
                    </div>

                    <button
                      onClick={handleSubmitReview}
                      disabled={!selectedRevieweeId}
                      className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:bg-slate-400 disabled:cursor-not-allowed"
                    >
                      {t.submitReview}
                    </button>
                  </div>
                )}

                {/* FR-S28: View Released Results */}
                {selectedEval.released && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-600">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t.resultsReleased}</p>
                      <button
                        onClick={() => loadPeerResults(selectedEval.evaluation_id)}
                        className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                      >
                        {t.viewMyResults}
                      </button>
                    </div>
                    {peerResults?.my_results?.length > 0 ? (
                      <div className="space-y-2">
                        {peerResults.my_results.map((result: any, i: number) => (
                          <div key={i} className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 p-3">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.from} {result.reviewer_name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{t.scoreLabel}: {result.score}/10</p>
                            {result.comments && <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{result.comments}</p>}
                          </div>
                        ))}
                      </div>
                    ) : peerResults ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">{t.noResults}</p>
                    ) : null}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.noEvaluations}</p>
        )}
      </div>
    </div>
  );
}
