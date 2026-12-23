"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken } from "@/lib/auth";
import { authFetch, Toast } from "../shared";
import { v, validateField } from "@/lib/validation";

interface ClassSubject {
  class_subject_id: number;
  class_id: number;
  school_class?: { class_name: string };
  subject?: { subject_name: string };
}

interface WeeklyPlanEntry {
  week: number;
  title: string;
  objectives: string;
  materials: string;
  activities: string;
  assessment: string;
}

interface LessonPlan {
  lesson_plan_id: number;
  title: string;
  objectives: string[];
  materials: string[];
  activities: string[];
  assessment?: string;
  week_number?: number;
  term: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  review_comments?: string;
  submitted_at?: string;
  reviewed_at?: string;
  class_subject?: ClassSubject;
}

export default function LessonPlansPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [classes, setClasses] = useState<ClassSubject[]>([]);
  const [lessonPlans, setLessonPlans] = useState<LessonPlan[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals & form state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<LessonPlan | null>(null);
  const [viewingPlan, setViewingPlan] = useState<LessonPlan | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [submittingApprovalId, setSubmittingApprovalId] = useState<number | null>(null);

  const [form, setForm] = useState({
    class_subject_id: "",
    title: "",
    term: "1",
    week_number: "1",
    objectives: "",
    materials: "",
    activities: "",
    assessment: "",
  });

  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);

  // Per-week lesson plan entries for bulk creation
  const [weeklyEntries, setWeeklyEntries] = useState<WeeklyPlanEntry[]>([]);

  const showToast = (text: string, type: Toast["type"]) => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    const savedToken = getToken("TEACHER");
    if (!savedToken) {
      router.push("/login");
      return;
    }
    setToken(savedToken);
    loadData(savedToken);
  }, [router]);

  async function loadData(tok: string) {
    try {
      const [classesData, plansData] = await Promise.all([
        authFetch("/api/teacher/classes", {}, tok),
        authFetch("/api/teacher/lesson-plans", {}, tok),
      ]);

      const classList = Array.isArray(classesData) ? classesData : [];
      setClasses(classList);

      const plansList = Array.isArray(plansData) ? plansData : [];
      setLessonPlans(plansList);
    } catch (e: any) {
      showToast(e.message || "Failed to load lesson plans", "error");
    } finally {
      setLoading(false);
    }
  }

  function openCreateModal() {
    setEditingPlan(null);
    setForm({
      class_subject_id: classes[0]?.class_subject_id ? String(classes[0].class_subject_id) : "",
      title: "",
      term: "1",
      week_number: "1",
      objectives: "",
      materials: "",
      activities: "",
      assessment: "",
    });
    setWeeklyEntries([emptyWeeklyEntry(1)]);
    setFormErrors([]);
    setModalOpen(true);
  }

  function openEditModal(plan: LessonPlan) {
    if (plan.status === "APPROVED") {
      showToast("Approved lesson plans cannot be edited.", "error");
      return;
    }
    setEditingPlan(plan);
    setForm({
      class_subject_id: String(plan.class_subject?.class_subject_id || ""),
      title: plan.title,
      term: plan.term || "1",
      week_number: plan.week_number ? String(plan.week_number) : "1",
      objectives: Array.isArray(plan.objectives) ? plan.objectives.join("\n") : String(plan.objectives || ""),
      materials: Array.isArray(plan.materials) ? plan.materials.join("\n") : String(plan.materials || ""),
      activities: Array.isArray(plan.activities) ? plan.activities.join("\n") : String(plan.activities || ""),
      assessment: plan.assessment || "",
    });
    setWeeklyEntries([]);
    setFormErrors([]);
    setModalOpen(true);
  }

  // Create mode always produces one separate lesson plan per weekly entry
  const isCreateWeekly = !editingPlan;

  function emptyWeeklyEntry(week: number): WeeklyPlanEntry {
    return { week, title: "", objectives: "", materials: "", activities: "", assessment: "" };
  }

  function addWeeklyEntry() {
    setWeeklyEntries((prev) => {
      const nextWeek = prev.length > 0 ? Math.max(...prev.map((e) => e.week)) + 1 : 1;
      return [...prev, emptyWeeklyEntry(Math.min(nextWeek, 52))];
    });
  }

  function removeWeeklyEntry(week: number) {
    setWeeklyEntries((prev) => prev.filter((e) => e.week !== week));
  }

  function updateWeeklyEntry(week: number, field: keyof WeeklyPlanEntry, value: string | number) {
    setWeeklyEntries((prev) =>
      prev.map((e) => (e.week === week ? { ...e, [field]: value } : e))
    );
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    const errors: string[] = [];

    if (editingPlan) {
      const titleError = validateField(form.title, [
        v.required("Lesson plan title"),
        v.minLength(3, "Lesson plan title"),
        v.maxLength(200, "Lesson plan title"),
      ]);
      if (titleError) errors.push(titleError);
    }
    if (!form.class_subject_id) errors.push("Please select a class/subject.");

    if (isCreateWeekly) {
      if (weeklyEntries.length === 0) {
        errors.push("Add at least one weekly lesson plan.");
      } else {
        const seenWeeks = new Set<number>();
        weeklyEntries.forEach((entry) => {
          const weekError = validateField(entry.week, [
            v.number({ label: `Week ${entry.week} number`, min: 1, max: 52, integer: true, required: true }),
          ]);
          if (weekError) {
            errors.push(weekError);
          }
          if (seenWeeks.has(entry.week)) {
            errors.push(`Week ${entry.week}: duplicate week number.`);
          }
          seenWeeks.add(entry.week);
          const entryTitleError = validateField(entry.title, [
            v.required(`Week ${entry.week} title`),
            v.minLength(3, `Week ${entry.week} title`),
            v.maxLength(200, `Week ${entry.week} title`),
          ]);
          if (entryTitleError) {
            errors.push(entryTitleError);
          }
          if (!entry.objectives.trim()) errors.push(`Week ${entry.week}: learning objectives are required.`);
          if (!entry.materials.trim()) errors.push(`Week ${entry.week}: teaching materials are required.`);
          if (!entry.activities.trim()) errors.push(`Week ${entry.week}: teaching activities are required.`);
          if (!entry.assessment.trim()) errors.push(`Week ${entry.week}: assessment method is required.`);
        });
      }
    } else {
      if (!form.objectives.trim()) errors.push("Learning objectives are required.");
      if (!form.materials.trim()) errors.push("Teaching materials/resources are required.");
      if (!form.activities.trim()) errors.push("Teaching activities are required.");
      if (!form.assessment.trim()) errors.push("Assessment method is required.");

      const single = parseInt(form.week_number);
      const weekError = validateField(form.week_number, [
        v.number({ label: "Week number", min: 1, max: 52, integer: true, required: true }),
      ]);
      if (weekError) {
        errors.push(weekError);
      } else if (isNaN(single) || single < 1 || single > 52) {
        errors.push("Week number must be between 1 and 52.");
      }
    }

    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors([]);
    setFormSubmitting(true);

    try {
      if (editingPlan) {
        await authFetch(`/api/teacher/lesson-plans/${editingPlan.lesson_plan_id}`, {
          method: "PUT",
          body: JSON.stringify({
            class_subject_id: parseInt(form.class_subject_id),
            title: form.title.trim(),
            term: form.term,
            week_number: parseInt(form.week_number) || 1,
            objectives: form.objectives.split("\n").map((s) => s.trim()).filter(Boolean),
            materials: form.materials.split("\n").map((s) => s.trim()).filter(Boolean),
            activities: form.activities.split("\n").map((s) => s.trim()).filter(Boolean),
            assessment: form.assessment.trim(),
          }),
        }, token);
        showToast("Lesson plan updated successfully!", "success");
      } else {
        // Create mode: one separate lesson plan per weekly entry
        for (const entry of weeklyEntries) {
          await authFetch("/api/teacher/lesson-plans", {
            method: "POST",
            body: JSON.stringify({
              class_subject_id: parseInt(form.class_subject_id),
              title: entry.title.trim().slice(0, 200),
              term: form.term,
              week_number: entry.week,
              objectives: entry.objectives.split("\n").map((s) => s.trim()).filter(Boolean),
              materials: entry.materials.split("\n").map((s) => s.trim()).filter(Boolean),
              activities: entry.activities.split("\n").map((s) => s.trim()).filter(Boolean),
              assessment: entry.assessment.trim(),
            }),
          }, token);
        }
        showToast(
          weeklyEntries.length > 1
            ? `Created ${weeklyEntries.length} separate weekly lesson plans!`
            : "Lesson plan created successfully!",
          "success"
        );
      }

      setModalOpen(false);
      const updatedList = await authFetch("/api/teacher/lesson-plans", {}, token);
      setLessonPlans(Array.isArray(updatedList) ? updatedList : []);
    } catch (e: any) {
      showToast(e.message || "Failed to save lesson plan", "error");
    } finally {
      setFormSubmitting(false);
    }
  }

  // Submit plan for Department Head approval
  async function handleSubmitForApproval(planId: number) {
    setSubmittingApprovalId(planId);
    try {
      await authFetch(`/api/teacher/lesson-plans/${planId}/submit`, { method: "POST" }, token);
      showToast("Lesson plan submitted to Department Head for review!", "success");

      setLessonPlans((prev) =>
        prev.map((p) => (p.lesson_plan_id === planId ? { ...p, status: "PENDING" } : p))
      );
    } catch (e: any) {
      showToast(e.message || "Failed to submit lesson plan", "error");
    } finally {
      setSubmittingApprovalId(null);
    }
  }

  function getStatusBadge(status: LessonPlan["status"]) {
    switch (status) {
      case "APPROVED":
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400">
            ✓ Approved
          </span>
        );
      case "REJECTED":
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">
            ✕ Needs Revision
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
            ◷ Pending Approval
          </span>
        );
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-emerald-200 dark:border-slate-600 border-t-emerald-600 dark:border-t-emerald-400 rounded-full animate-spin" />
          <p className="text-slate-500 dark:text-slate-400 font-medium">Loading lesson plans...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-6 right-6 z-50 flex items-center gap-3 rounded-xl border px-5 py-4 shadow-lg max-w-sm animate-in slide-in-from-right-4 duration-300 ${
            toast.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-900/40 border-emerald-200 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300"
              : "bg-red-50 dark:bg-red-900/40 border-red-200 dark:border-red-700 text-red-800 dark:text-red-300"
          }`}
        >
          <span className="text-sm font-medium">{toast.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-emerald-500 to-teal-600 p-6 sm:p-8 text-white shadow-lg shadow-emerald-600/20">
        <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="absolute right-16 bottom-0 w-24 h-24 rounded-full bg-teal-300/20 blur-xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-[11px] font-semibold uppercase tracking-wider mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
              Teacher Portal
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold">
              Lesson Plans
            </h1>
            <p className="text-emerald-50/90 mt-1 text-sm">
              Curriculum tracking, pedagogical preparation, and departmental reviews
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-emerald-700 hover:bg-emerald-50 transition shadow-lg shadow-emerald-900/20 active:scale-[0.98]"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Create Lesson Plan
          </button>
        </div>

        {/* Stats */}
        <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
          {[
            { label: "Total Plans", value: lessonPlans.length, icon: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" },
            { label: "Pending", value: lessonPlans.filter((p) => p.status === "PENDING").length, icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" },
            { label: "Approved", value: lessonPlans.filter((p) => p.status === "APPROVED").length, icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
            { label: "Needs Revision", value: lessonPlans.filter((p) => p.status === "REJECTED").length, icon: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d={s.icon} />
                </svg>
              </div>
              <div>
                <p className="text-xl font-bold leading-none">{s.value}</p>
                <p className="text-[11px] text-emerald-50/80 mt-1">{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* List of Lesson Plans */}
      {lessonPlans.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-12 text-center">
          <svg className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">No Lesson Plans Submitted</h3>
          <p className="text-slate-500 dark:text-slate-400 mt-1 mb-4 text-sm">
            Prepare and submit your weekly lesson plans for Department Head evaluation.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 transition"
          >
            Create First Plan
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {lessonPlans.map((plan) => (
            <div
              key={plan.lesson_plan_id}
              className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 p-5 sm:p-6 shadow-sm flex flex-col justify-between transition hover:shadow-lg hover:-translate-y-0.5 hover:border-emerald-200 dark:hover:border-emerald-800/60"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                    {plan.class_subject?.school_class?.class_name || "Class"} — {plan.class_subject?.subject?.subject_name || "Subject"}
                  </span>
                  {getStatusBadge(plan.status)}
                </div>

                <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-3">
                  {plan.title}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-2">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 font-semibold text-slate-600 dark:text-slate-300">
                    Term {plan.term || "1"}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800/50">
                    Week {plan.week_number || "1"}
                  </span>
                </div>

                {/* Review comments if rejected */}
                {plan.status === "REJECTED" && plan.review_comments && (
                  <div className="mt-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-3 text-xs text-red-700 dark:text-red-300">
                    <p className="font-semibold mb-1">Department Head Feedback:</p>
                    <p>{plan.review_comments}</p>
                  </div>
                )}

                {/* Summary previews */}
                <div className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <div>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Objectives:</span>{" "}
                    {Array.isArray(plan.objectives)
                      ? plan.objectives.slice(0, 2).join("; ") + (plan.objectives.length > 2 ? "..." : "")
                      : plan.objectives}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Activities:</span>{" "}
                    {Array.isArray(plan.activities)
                      ? plan.activities.slice(0, 2).join("; ") + (plan.activities.length > 2 ? "..." : "")
                      : plan.activities}
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setViewingPlan(plan)}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-600 transition"
                >
                  View Details →
                </button>

                <div className="flex items-center gap-2">
                  {plan.status !== "APPROVED" && (
                    <button
                      type="button"
                      onClick={() => openEditModal(plan)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                    >
                      Edit
                    </button>
                  )}

                  {plan.status === "REJECTED" && (
                    <button
                      type="button"
                      disabled={submittingApprovalId === plan.lesson_plan_id}
                      onClick={() => handleSubmitForApproval(plan.lesson_plan_id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
                    >
                      Resubmit
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── CREATE / EDIT MODAL ───────────────────────────────────────────── */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-stretch sm:items-center justify-center sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 w-full sm:max-w-3xl sm:rounded-3xl rounded-none shadow-2xl border-0 sm:border border-slate-200 dark:border-slate-700 p-5 sm:p-8 space-y-6 my-0 sm:my-8">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {editingPlan ? "Edit Lesson Plan" : "Create New Lesson Plan"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg"
              >
                ✕
              </button>
            </div>

            {formErrors.length > 0 && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4">
                <ul className="list-disc list-inside space-y-1">
                  {formErrors.map((err, i) => (
                    <li key={i} className="text-sm text-red-600 dark:text-red-400 font-medium">
                      {err}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <form onSubmit={handleSavePlan} className="space-y-4">
              {/* Title — only for editing an existing plan; create mode uses per-week titles */}
              {editingPlan && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Lesson Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g., Photosynthesis and Cellular Respiration Lab"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}

              <div className={`grid gap-4 ${editingPlan ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Class & Subject *
                  </label>
                  <select
                    value={form.class_subject_id}
                    onChange={(e) => setForm({ ...form, class_subject_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {classes.map((cls) => (
                      <option key={cls.class_subject_id} value={cls.class_subject_id}>
                        {cls.school_class?.class_name} — {cls.subject?.subject_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Term
                  </label>
                  <select
                    value={form.term}
                    onChange={(e) => setForm({ ...form, term: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="1">Term 1</option>
                    <option value="2">Term 2</option>
                    <option value="3">Term 3</option>
                  </select>
                </div>

                {editingPlan && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Week Number
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="52"
                      value={form.week_number}
                      onChange={(e) => setForm({ ...form, week_number: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                )}
              </div>

              {editingPlan && (
              <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Learning Objectives (one per line) *
                </label>
                <textarea
                  rows={3}
                  value={form.objectives}
                  onChange={(e) => setForm({ ...form, objectives: e.target.value })}
                  placeholder="- Understand the chemical equation of photosynthesis&#10;- Identify the role of chlorophyll"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Materials & Resources (one per line) *
                </label>
                <textarea
                  rows={2}
                  value={form.materials}
                  onChange={(e) => setForm({ ...form, materials: e.target.value })}
                  placeholder="- Biology Textbook Chapter 4&#10;- Microscope slides and leaf samples"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Teaching Activities & Procedures *
                </label>
                <textarea
                  rows={3}
                  value={form.activities}
                  onChange={(e) => setForm({ ...form, activities: e.target.value })}
                  placeholder="1. Introduction lecture (15 mins)&#10;2. Group lab experiment (25 mins)&#10;3. Class discussion & Q&A (10 mins)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Assessment & Evaluation Method *
                </label>
                <input
                  type="text"
                  value={form.assessment}
                  onChange={(e) => setForm({ ...form, assessment: e.target.value })}
                  placeholder="e.g., Short quiz at end of period and lab worksheet evaluation"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              </>
              )}

              {/* ── PER-WEEK SEPARATE LESSON PLAN ENTRIES (create mode) ── */}
              {isCreateWeekly && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        Weekly Lesson Plans ({weeklyEntries.length} separate plan{weeklyEntries.length > 1 ? "s" : ""})
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Each week is created as its own lesson plan — fill in each one separately.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addWeeklyEntry}
                      disabled={weeklyEntries.length >= 52}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition shadow-sm disabled:opacity-50"
                    >
                      + Add Week
                    </button>
                  </div>

                  {weeklyEntries.map((entry, idx) => (
                    <div
                      key={entry.week}
                      className="rounded-2xl border border-emerald-200/70 dark:border-emerald-800/60 bg-gradient-to-br from-emerald-50/60 to-white dark:from-emerald-950/20 dark:to-slate-800/40 p-4 sm:p-5 space-y-3 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Week</span>
                            <input
                              type="number"
                              min="1"
                              max="52"
                              value={entry.week}
                              onChange={(e) =>
                                updateWeeklyEntry(entry.week, "week", parseInt(e.target.value) || entry.week)
                              }
                              className="w-16 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 text-center focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </span>
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 text-white">
                            Plan #{idx + 1}
                          </span>
                        </div>
                        {weeklyEntries.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeWeeklyEntry(entry.week)}
                            className="text-[11px] font-semibold text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 px-2 py-1 rounded-lg transition"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                          Lesson Title *
                        </label>
                        <input
                          type="text"
                          value={entry.title}
                          onChange={(e) =>
                            setWeeklyEntries((prev) =>
                              prev.map((en) => (en.week === entry.week ? { ...en, title: e.target.value } : en))
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                            Learning Objectives *
                          </label>
                          <textarea
                            rows={3}
                            value={entry.objectives}
                            onChange={(e) =>
                              setWeeklyEntries((prev) =>
                                prev.map((en) => (en.week === entry.week ? { ...en, objectives: e.target.value } : en))
                              )
                            }
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                            Materials & Resources *
                          </label>
                          <textarea
                            rows={3}
                            value={entry.materials}
                            onChange={(e) =>
                              setWeeklyEntries((prev) =>
                                prev.map((en) => (en.week === entry.week ? { ...en, materials: e.target.value } : en))
                              )
                            }
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                            Teaching Activities *
                          </label>
                          <textarea
                            rows={3}
                            value={entry.activities}
                            onChange={(e) =>
                              setWeeklyEntries((prev) =>
                                prev.map((en) => (en.week === entry.week ? { ...en, activities: e.target.value } : en))
                              )
                            }
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                            Assessment Method *
                          </label>
                          <input
                            type="text"
                            value={entry.assessment}
                            onChange={(e) =>
                              setWeeklyEntries((prev) =>
                                prev.map((en) => (en.week === entry.week ? { ...en, assessment: e.target.value } : en))
                              )
                            }
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition shadow-md disabled:opacity-50"
                >
                  {formSubmitting ? "Saving..." : editingPlan ? "Update Plan" : "Create & Submit Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DETAILS MODAL ────────────────────────────────────────────────── */}
      {viewingPlan && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-stretch sm:items-center justify-center sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-none sm:rounded-3xl max-w-lg sm:max-w-xl w-full p-5 sm:p-6 shadow-2xl border-0 sm:border border-slate-200 dark:border-slate-700 space-y-4 my-0 sm:my-8">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">{viewingPlan.title}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {viewingPlan.class_subject?.school_class?.class_name} · Term {viewingPlan.term} · Week {viewingPlan.week_number}
                </p>
              </div>
              {getStatusBadge(viewingPlan.status)}
            </div>

            <div className="space-y-3 pt-2 text-xs text-slate-700 dark:text-slate-300">
              <div>
                <p className="font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-1">Objectives</p>
                <ul className="list-disc list-inside space-y-1">
                  {(Array.isArray(viewingPlan.objectives) ? viewingPlan.objectives : [viewingPlan.objectives]).map((o, i) => (
                    <li key={i}>{o}</li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-1">Resources & Materials</p>
                <ul className="list-disc list-inside space-y-1">
                  {(Array.isArray(viewingPlan.materials) ? viewingPlan.materials : [viewingPlan.materials]).map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-1">Activities & Procedure</p>
                <ul className="list-disc list-inside space-y-1">
                  {(Array.isArray(viewingPlan.activities) ? viewingPlan.activities : [viewingPlan.activities]).map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>

              {viewingPlan.assessment && (
                <div>
                  <p className="font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-1">Assessment</p>
                  <p>{viewingPlan.assessment}</p>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-100 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewingPlan(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
