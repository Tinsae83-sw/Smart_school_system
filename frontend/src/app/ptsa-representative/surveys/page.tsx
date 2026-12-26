"use client";

import { useCallback, useEffect, useState } from "react";
import { ptsaFetch } from "@/lib/api";
import { toast } from "@/components/Toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";
import { v, validateForm, toTrimmedString, type ValidationRules } from "@/lib/validation";

type SurveyQuestion = {
  question_id: number;
  question_text: string;
  question_type: string;
  options?: string[];
};

type Survey = {
  survey_id: number;
  title: string;
  description: string;
  academic_year?: string;
  term?: string;
  questions?: SurveyQuestion[];
  created_at: string;
  created_by?: string;
  can_manage?: boolean;
  status: string;
  response_count: number;
  target_audience: string;
};

type SurveyResponse = {
  response_id: number;
  survey_id: number;
  respondent_id: string;
  responses: Record<string, string>;
  submitted_at: string;
};

function audienceLabel(code: string, t: typeof ptsaTranslations.en): string {
  if (code === "ALL" || code === "ALL_PARENTS") return t.audienceAllParents;
  if (code === "PTSA") return t.audiencePtsaOnly;
  if (code === "GRADE_9_10") return t.audienceGrade910;
  if (code === "GRADE_11_12") return t.audienceGrade1112;
  return code.replace(/_/g, " ");
}

export default function SurveysPage() {
  const { language } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [surveyResults, setSurveyResults] = useState<SurveyResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [selectedSurveyId, setSelectedSurveyId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [newSurvey, setNewSurvey] = useState({
    title: "",
    description: "",
    target_audience: "ALL",
    questions: [] as SurveyQuestion[],
  });

  const [currentQuestion, setCurrentQuestion] = useState({
    question_text: "",
    question_type: "rating",
    options: "",
  });
  const [surveyErrors, setSurveyErrors] = useState<Record<string, string>>({});
  const [questionErrors, setQuestionErrors] = useState<Record<string, string>>({});

  const loadSurveysData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [surveysRes, resultsRes] = await Promise.all([
        ptsaFetch("/surveys"),
        ptsaFetch("/surveys/results"),
      ]);

      if (!surveysRes.ok || !resultsRes.ok) {
        setLoadError("Unable to load some survey data. Please try again.");
      }

      if (surveysRes.ok) setSurveys(await surveysRes.json());
      if (resultsRes.ok) setSurveyResults(await resultsRes.json());
    } catch (error) {
      console.error("Error loading surveys data:", error);
      setLoadError("Failed to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSurveysData();
  }, [loadSurveysData]);

  function addQuestion() {
    const rules: ValidationRules = {
      question_text: [v.required("Question"), v.maxLength(500, "Question")],
      question_type: [v.enum(["rating", "yes_no", "multiple_choice", "open_ended"], "Question type")],
      options: [
        (value, values) => {
          if ((values.question_type as string) !== "multiple_choice") return null;
          const opts = toTrimmedString(value).split(",").map((o) => o.trim()).filter(Boolean);
          return opts.length >= 2 ? null : "Multiple choice questions need at least 2 comma-separated options.";
        },
      ],
    };
    const { isValid, errors } = validateForm(currentQuestion, rules);
    if (!isValid) {
      setQuestionErrors(errors);
      toast.error(errors.question_text ?? errors.options ?? "Please check the question fields.");
      return;
    }
    setQuestionErrors({});

    let parsedOptions: string[] | undefined;
    if (currentQuestion.question_type === "multiple_choice") {
      parsedOptions = currentQuestion.options
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean);
    }

    const question: SurveyQuestion = {
      question_id: Date.now() + Math.floor(Math.random() * 1000),
      question_text: currentQuestion.question_text.trim(),
      question_type: currentQuestion.question_type,
      options: parsedOptions,
    };

    setNewSurvey({
      ...newSurvey,
      questions: [...newSurvey.questions, question],
    });

    setCurrentQuestion({ question_text: "", question_type: "rating", options: "" });
  }

  function removeQuestion(questionId: number) {
    setNewSurvey({
      ...newSurvey,
      questions: newSurvey.questions.filter((q) => q.question_id !== questionId),
    });
  }

  async function createSurvey() {
    const rules: ValidationRules = {
      title: [v.required("Title"), v.maxLength(200, "Title")],
      description: [v.required("Description"), v.maxLength(1000, "Description")],
      target_audience: [v.enum(["ALL", "ALL_PARENTS", "PTSA", "GRADE_9_10", "GRADE_11_12"], "Target audience")],
      questions: [
        (value) => ((Array.isArray(value) ? value.length : 0) > 0 ? null : "Add at least one question."),
      ],
    };
    const { isValid, errors } = validateForm(newSurvey, rules);
    if (!isValid) {
      setSurveyErrors(errors);
      toast.error(t.surveyValidation);
      return;
    }
    setSurveyErrors({});

    setCreating(true);
    try {
      const res = await ptsaFetch("/surveys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newSurvey.title.trim(),
          description: newSurvey.description.trim(),
          target_audience: newSurvey.target_audience,
          questions: newSurvey.questions,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.surveyCreateFail);
        return;
      }
      setNewSurvey({ title: "", description: "", target_audience: "ALL", questions: [] });
      setSurveyErrors({});
      setQuestionErrors({});
      setCurrentQuestion({ question_text: "", question_type: "rating", options: "" });
      setShowCreateForm(false);
      await loadSurveysData();
      toast.success(t.surveyCreated);
    } catch (error) {
      console.error("Error creating survey:", error);
      toast.error(t.surveyCreateFail);
    } finally {
      setCreating(false);
    }
  }

  async function sendSurvey(surveyId: number) {
    setBusyId(surveyId);
    try {
      const res = await ptsaFetch(`/surveys/${surveyId}/send`, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.surveySendFail);
        return;
      }
      await loadSurveysData();
      toast.success(t.surveySent);
    } catch (error) {
      console.error("Error sending survey:", error);
      toast.error(t.surveySendFail);
    } finally {
      setBusyId(null);
    }
  }

  async function closeSurvey(surveyId: number) {
    setBusyId(surveyId);
    try {
      const res = await ptsaFetch(`/surveys/${surveyId}/close`, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.requestFailed);
        return;
      }
      await loadSurveysData();
      toast.success("Survey closed.");
    } catch {
      toast.error(t.requestFailed);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteSurvey(surveyId: number) {
    setBusyId(surveyId);
    try {
      const res = await ptsaFetch(`/surveys/${surveyId}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.requestFailed);
        return;
      }
      setConfirmDeleteId(null);
      if (selectedSurveyId === surveyId) setSelectedSurveyId(null);
      await loadSurveysData();
      toast.success("Survey deleted.");
    } catch {
      toast.error(t.requestFailed);
    } finally {
      setBusyId(null);
    }
  }

  const selectedSurvey = surveys.find((s) => s.survey_id === selectedSurveyId) || null;
  const selectedResponses = selectedSurveyId
    ? surveyResults.filter((r) => r.survey_id === selectedSurveyId)
    : [];

  function questionTypeLabel(type: string): string {
    if (type === "rating") return t.qTypeRating;
    if (type === "yes_no") return t.qTypeYesNo;
    if (type === "multiple_choice") return t.qTypeMultipleChoice;
    return t.qTypeOpenEnded;
  }

  function statusLabel(status: string): string {
    if (status === "Active") return t.statusActive;
    if (status === "Closed") return t.statusClosed;
    return t.statusDraft;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.survTitle}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.survSubtitle}</p>
        </div>
        <button
          onClick={() => setShowCreateForm(true)}
          className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
        >
          {t.createSurvey}
        </button>
      </div>

      {loadError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">
          <span>{loadError}</span>
          <button onClick={loadSurveysData} className="font-semibold underline">
            {t.retry}
          </button>
        </div>
      )}

      {showCreateForm && (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.newSurveyTitle}</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.titleRequired}</label>
              <input
                type="text"
                value={newSurvey.title}
                onChange={(e) => setNewSurvey({ ...newSurvey, title: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${surveyErrors.title ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                placeholder={t.surveyTitlePlaceholder}
              />
              {surveyErrors.title && <p className="mt-1 text-xs text-red-600">{surveyErrors.title}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.descriptionRequired}</label>
              <textarea
                value={newSurvey.description}
                onChange={(e) => setNewSurvey({ ...newSurvey, description: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none resize-none ${surveyErrors.description ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                rows={2}
                placeholder={t.surveyDescPlaceholder}
              />
              {surveyErrors.description && <p className="mt-1 text-xs text-red-600">{surveyErrors.description}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.targetAudience}</label>
              <select
                value={newSurvey.target_audience}
                onChange={(e) => setNewSurvey({ ...newSurvey, target_audience: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
              >
                <option value="ALL">{t.audienceAllParents}</option>
                <option value="GRADE_9_10">{t.audienceGrade910}</option>
                <option value="GRADE_11_12">{t.audienceGrade1112}</option>
                <option value="PTSA">{t.audiencePtsaOnly}</option>
              </select>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                {t.questionsLabel} ({newSurvey.questions.length})
              </h3>
              {surveyErrors.questions && <p className="mb-2 text-xs text-red-600">{surveyErrors.questions}</p>}
              <div className="space-y-2.5">
                {newSurvey.questions.map((question, idx) => (
                  <div key={question.question_id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {idx + 1}. {question.question_text}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {questionTypeLabel(question.question_type)}
                        {question.options?.length ? ` • ${question.options.join(", ")}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeQuestion(question.question_id)}
                      className="text-rose-600 hover:text-rose-700 p-1"
                      aria-label="Remove question"
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/30 p-4 border border-slate-200/80 dark:border-slate-700">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.questionTypeLabel}</label>
                  <select
                    value={currentQuestion.question_type}
                    onChange={(e) => setCurrentQuestion({ ...currentQuestion, question_type: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                  >
                    <option value="rating">{t.qTypeRating}</option>
                    <option value="yes_no">{t.qTypeYesNo}</option>
                    <option value="multiple_choice">{t.qTypeMultipleChoice}</option>
                    <option value="open_ended">{t.qTypeOpenEnded}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.questionLabel}</label>
                  <input
                    type="text"
                    value={currentQuestion.question_text}
                    onChange={(e) => setCurrentQuestion({ ...currentQuestion, question_text: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addQuestion();
                      }
                    }}
                    className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${questionErrors.question_text ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                    placeholder={t.questionPlaceholder}
                  />
                  {questionErrors.question_text && <p className="mt-1 text-xs text-red-600">{questionErrors.question_text}</p>}
                </div>
                {currentQuestion.question_type === "multiple_choice" && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.optionsLabel}</label>
                    <input
                      type="text"
                      value={currentQuestion.options}
                      onChange={(e) => setCurrentQuestion({ ...currentQuestion, options: e.target.value })}
                      className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${questionErrors.options ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                      placeholder={t.optionsPlaceholder}
                    />
                    {questionErrors.options && <p className="mt-1 text-xs text-red-600">{questionErrors.options}</p>}
                  </div>
                )}
                <button
                  type="button"
                  onClick={addQuestion}
                  className="w-full rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 p-3 text-sm font-medium text-slate-600 dark:text-slate-300 hover:border-teal-500 hover:text-teal-600 transition"
                >
                  {t.addQuestion}
                </button>
              </div>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={createSurvey}
              disabled={creating}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 transition"
            >
              {creating ? t.saving : t.createSurvey}
            </button>
            <button
              onClick={() => setShowCreateForm(false)}
              disabled={creating}
              className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-600 transition"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500 dark:text-slate-400">{t.loadingSurveys}</div>
        </div>
      ) : (
        <>
          {/* Surveys List */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.mySurveys}</h2>
            <div className="space-y-3">
              {surveys.map((survey) => (
                <div
                  key={survey.survey_id}
                  className={`rounded-xl border p-4 transition ${
                    selectedSurveyId === survey.survey_id
                      ? "border-teal-500 bg-teal-50/30 dark:bg-teal-900/10"
                      : "border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-600"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            survey.status === "Active"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                              : survey.status === "Closed"
                              ? "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
                              : "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                          }`}
                        >
                          {statusLabel(survey.status)}
                        </span>
                        <span className="rounded-full bg-teal-50 dark:bg-teal-900/30 px-2.5 py-0.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                          {audienceLabel(survey.target_audience, t)}
                        </span>
                        {survey.academic_year && (
                          <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                            {survey.academic_year}
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-slate-900 dark:text-white text-sm">{survey.title}</p>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{survey.description}</p>
                      <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{t.responsesLabel}: {survey.response_count}</span>
                        {survey.questions && <span>{t.questionsLabel}: {survey.questions.length}</span>}
                        <span>{t.createdLabel}: {new Date(survey.created_at).toLocaleDateString(dateLocale)}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {survey.status === "Draft" && (
                        <button
                          disabled={busyId === survey.survey_id}
                          onClick={() => sendSurvey(survey.survey_id)}
                          className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700 disabled:opacity-50 transition"
                        >
                          {t.sendSurvey}
                        </button>
                      )}
                      {survey.status === "Active" && (
                        <button
                          disabled={busyId === survey.survey_id}
                          onClick={() => closeSurvey(survey.survey_id)}
                          className="rounded-lg bg-amber-50 dark:bg-amber-900/30 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-100 disabled:opacity-50 transition"
                        >
                          Close Survey
                        </button>
                      )}
                      <button
                        onClick={() =>
                          setSelectedSurveyId(
                            selectedSurveyId === survey.survey_id ? null : survey.survey_id
                          )
                        }
                        className="rounded-lg bg-slate-100 dark:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition"
                      >
                        {t.viewResults}
                      </button>
                      {survey.can_manage && (
                        <button
                          disabled={busyId === survey.survey_id}
                          onClick={() => setConfirmDeleteId(survey.survey_id)}
                          className="rounded-lg bg-rose-50 dark:bg-rose-900/30 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50 transition"
                        >
                          {t.delete}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {surveys.length === 0 && (
                <p className="text-sm text-slate-400">{t.noSurveys}</p>
              )}
            </div>
          </div>

          {/* Survey Results */}
          {selectedSurvey && (
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {t.surveyResults}: {selectedSurvey.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedResponses.length} {t.responsesLabel.toLowerCase()}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedSurveyId(null)}
                  className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                  aria-label={t.close}
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {selectedSurvey.questions && selectedSurvey.questions.length > 0 && (
                <div className="mb-5 rounded-xl bg-slate-50 dark:bg-slate-900/50 p-4 border border-slate-200 dark:border-slate-700">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                    {t.questionsLabel}
                  </p>
                  <ol className="space-y-1.5 list-decimal pl-5 text-sm text-slate-700 dark:text-slate-300">
                    {selectedSurvey.questions.map((q) => (
                      <li key={q.question_id}>
                        <span className="font-medium">{q.question_text}</span>{" "}
                        <span className="text-xs text-slate-400">({questionTypeLabel(q.question_type)})</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="space-y-3">
                {selectedResponses.map((response) => (
                  <div key={response.response_id} className="rounded-xl bg-slate-50 dark:bg-slate-900/50 p-4 border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {t.responsePrefix} #{response.response_id} • {response.respondent_id}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {new Date(response.submitted_at).toLocaleDateString(dateLocale)}
                      </p>
                    </div>
                    <div className="space-y-2">
                      {Object.entries(response.responses).map(([question, answer]) => (
                        <div key={question} className="text-sm">
                          <p className="font-medium text-slate-700 dark:text-slate-200">{question}</p>
                          <p className="text-slate-600 dark:text-slate-400">{answer || "—"}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {selectedResponses.length === 0 && (
                  <p className="text-sm text-slate-400">{t.noResponses}</p>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setConfirmDeleteId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Delete survey?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This will permanently delete the survey and all collected responses.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => deleteSurvey(confirmDeleteId)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
              >
                {t.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
