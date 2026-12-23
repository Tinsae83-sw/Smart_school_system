"use client";

import React, { useEffect, useState } from "react";
import { vpAcademicApi } from "@/lib/api";
import { v, validateForm, validateField, type Validator } from "@/lib/validation";

const announcementValidators: Record<string, Validator[]> = {
  title: [v.required("Title"), v.minLength(3, "Title"), v.maxLength(150, "Title")],
  content: [v.required("Content"), v.minLength(5, "Content"), v.maxLength(2000, "Content")],
  target_audience: [v.enum(["ALL", "TEACHERS", "STUDENTS", "PARENTS"], "Audience")],
};

const conferenceValidators: Record<string, Validator[]> = {
  title: [v.required("Conference title"), v.minLength(2, "Conference title"), v.maxLength(150, "Conference title")],
  scheduled_date: [v.required("Scheduled date"), v.date("Scheduled date")],
  start_time: [v.pattern(/^\d{2}:\d{2}$/, "Start time must be in HH:MM format.")],
  location: [v.maxLength(150, "Location")],
  description: [v.maxLength(1000, "Description")],
};

const alertValidators: Record<string, Validator[]> = {
  title: [v.required("Alert title"), v.minLength(2, "Alert title"), v.maxLength(150, "Alert title")],
  message: [v.required("Message"), v.minLength(3, "Message"), v.maxLength(1000, "Message")],
  student_id: [v.number({ label: "Student ID", min: 1, integer: true })],
};

const evaluationValidators: Record<string, Validator[]> = {
  teacher_id: [v.required("Teacher")],
  rating: [v.number({ label: "Rating", min: 1, max: 5, integer: true, required: true })],
  comments: [v.required("Evaluation comments"), v.minLength(3, "Evaluation comments"), v.maxLength(2000, "Evaluation comments")],
  term: [v.enum(["Term 1", "Term 2"], "Term")],
};

type LessonPlan = {
  lesson_plan_id: number;
  title: string;
  term: string;
  week_number?: number;
  status: string;
  review_comments?: string;
  submitted_at: string;
  teacher?: { user?: { full_name: string } };
  class_subject?: { subject?: { subject_name: string }; school_class?: { class_name: string } };
};

export default function VPAcademicSupervisionPage() {
  const [activeTab, setActiveTab] = useState<"lesson-plans" | "departments" | "parents" | "announcements">("lesson-plans");
  const [lessonPlans, setLessonPlans] = useState<LessonPlan[]>([]);
  const [deptHeads, setDeptHeads] = useState<any[]>([]);
  const [deptPerf, setDeptPerf] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [parentFeedback, setParentFeedback] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [formError, setFormError] = useState("");
  const [annErrors, setAnnErrors] = useState<Record<string, string>>({});
  const [confErrors, setConfErrors] = useState<Record<string, string>>({});
  const [alertErrors, setAlertErrors] = useState<Record<string, string>>({});
  const [evalErrors, setEvalErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [reviewComments, setReviewComments] = useState<Record<number, string>>({});
  const [annForm, setAnnForm] = useState({ title: "", content: "", target_audience: "TEACHERS", is_urgent: false });
  const [confForm, setConfForm] = useState({ title: "", scheduled_date: "", start_time: "09:00", location: "", description: "" });
  const [alertForm, setAlertForm] = useState({ title: "", message: "", student_id: "" });
  const [evalForm, setEvalForm] = useState({ teacher_id: "", rating: "5", comments: "", term: "Term 1" });
  const [dhForm, setDhForm] = useState({ department_id: "", teacher_id: "" });

  async function fetchAll() {
    setLoading(true);
    try {
      const [lpRes, dhRes, dpRes, teachRes, pfRes, annRes] = await Promise.all([
        vpAcademicApi.get("/lesson-plans"),
        vpAcademicApi.get("/department-heads"),
        vpAcademicApi.get("/department-performance"),
        vpAcademicApi.get("/teachers"),
        vpAcademicApi.get("/parent-feedback"),
        vpAcademicApi.get("/announcements"),
      ]);
      if (lpRes.ok) setLessonPlans(await lpRes.json());
      if (dhRes.ok) setDeptHeads(await dhRes.json());
      if (dpRes.ok) setDeptPerf(await dpRes.json());
      if (teachRes.ok) {
        const data = await teachRes.json();
        setTeachers(Array.isArray(data) ? data : data.teachers || []);
      }
      if (pfRes.ok) setParentFeedback(await pfRes.json());
      if (annRes.ok) setAnnouncements(await annRes.json());
    } catch {
      setStatusMessage({ type: "error", message: "Failed to load supervision data." });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchAll();
  }, []);

  async function handleReviewLessonPlan(id: number, status: "APPROVED" | "REJECTED") {
    const comment = (reviewComments[id] || "").trim();
    if (status === "REJECTED" && comment.length < 3) {
      setStatusMessage({ type: "error", message: "Please enter review feedback (>= 3 chars) when rejecting a lesson plan." });
      return;
    }
    setSubmitting(true);
    try {
      const res = await vpAcademicApi.put(`/lesson-plans/${id}/review`, { status, review_comments: comment || "Approved by VP Academic" });
      if (res.ok) {
        setStatusMessage({ type: "success", message: `Lesson plan ${status.toLowerCase()}.` });
        window.dispatchEvent(new Event("vp-academic:refresh-notifications"));
        await fetchAll();
      } else {
        const d = await res.json().catch(() => ({}));
        setStatusMessage({ type: "error", message: d.error || "Failed to review lesson plan." });
      }
    } finally {
      setSubmitting(false);
    }
  }

  function makeBlurHandler<T extends Record<string, unknown>>(
    values: T,
    rules: Record<string, Validator[]>,
    setErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>
  ) {
    return (field: string) => {
      const message = validateField(values[field], rules[field], values as unknown as Record<string, unknown>);
      setErrors((prev) => {
        const next = { ...prev };
        if (message) next[field] = message;
        else delete next[field];
        return next;
      });
    };
  }

  const handleAnnBlur = makeBlurHandler(annForm, announcementValidators, setAnnErrors);
  const handleConfBlur = makeBlurHandler(confForm, conferenceValidators, setConfErrors);
  const handleAlertBlur = makeBlurHandler(alertForm, alertValidators, setAlertErrors);
  const handleEvalBlur = makeBlurHandler(evalForm, evaluationValidators, setEvalErrors);

  async function handlePostAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const validation = validateForm(annForm as unknown as Record<string, unknown>, announcementValidators);
    setAnnErrors(validation.errors);
    if (!validation.isValid) {
      setFormError(Object.values(validation.errors)[0]);
      return;
    }
    setSubmitting(true);
    try {
      const res = await vpAcademicApi.post("/announcements", annForm);
      if (res.ok) {
        setAnnForm({ title: "", content: "", target_audience: "TEACHERS", is_urgent: false });
        setAnnErrors({});
        setStatusMessage({ type: "success", message: "Announcement published." });
        await fetchAll();
      } else {
        const d = await res.json().catch(() => ({}));
        setFormError(d.error || "Failed to publish announcement.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleScheduleConference(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const validation = validateForm(confForm as unknown as Record<string, unknown>, conferenceValidators);
    setConfErrors(validation.errors);
    if (!validation.isValid) {
      setFormError(Object.values(validation.errors)[0]);
      return;
    }
    setSubmitting(true);
    try {
      const res = await vpAcademicApi.post("/conferences", confForm);
      if (res.ok) {
        setConfForm({ title: "", scheduled_date: "", start_time: "09:00", location: "", description: "" });
        setConfErrors({});
        setStatusMessage({ type: "success", message: "Parent-teacher conference scheduled." });
      } else {
        const d = await res.json().catch(() => ({}));
        setFormError(d.error || "Failed to schedule conference.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendParentAlert(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const validation = validateForm(alertForm as unknown as Record<string, unknown>, alertValidators);
    setAlertErrors(validation.errors);
    if (!validation.isValid) {
      setFormError(Object.values(validation.errors)[0]);
      return;
    }
    setSubmitting(true);
    try {
      const res = await vpAcademicApi.post("/parent-alerts", alertForm);
      if (res.ok) {
        setAlertForm({ title: "", message: "", student_id: "" });
        setAlertErrors({});
        setStatusMessage({ type: "success", message: "Academic alert sent to parents." });
      } else {
        const d = await res.json().catch(() => ({}));
        setFormError(d.error || "Failed to send parent alert.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTeacherEvaluation(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const validation = validateForm(evalForm as unknown as Record<string, unknown>, evaluationValidators);
    setEvalErrors(validation.errors);
    if (!validation.isValid) {
      setFormError(Object.values(validation.errors)[0]);
      return;
    }
    setSubmitting(true);
    try {
      const res = await vpAcademicApi.post("/teacher-evaluations", {
        teacher_id: Number(evalForm.teacher_id),
        rating: Number(evalForm.rating),
        comments: evalForm.comments.trim(),
        term: evalForm.term,
      });
      if (res.ok) {
        setEvalForm({ teacher_id: "", rating: "5", comments: "", term: "Term 1" });
        setEvalErrors({});
        setStatusMessage({ type: "success", message: "Teacher evaluation submitted." });
      } else {
        const d = await res.json().catch(() => ({}));
        setFormError(d.error || "Failed to submit evaluation.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-slate-900 dark:text-white">Academic Supervision &amp; Communications</h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Review lesson plans, oversee department heads &amp; evaluations, schedule conferences, and post academic notices
        </p>
      </div>

      {statusMessage && (
        <div className={`rounded-xl px-4 py-2.5 text-sm border ${statusMessage.type === "success" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-rose-50 text-rose-800 border-rose-200"}`}>
          {statusMessage.message}
        </div>
      )}

      <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 p-1 border border-slate-200 dark:border-slate-700">
        {[
          { key: "lesson-plans" as const, label: `Lesson Plans (${lessonPlans.length})` },
          { key: "departments" as const, label: `Dept Heads & Evaluations (${deptHeads.length})` },
          { key: "parents" as const, label: `Parent Conferences & Alerts (${parentFeedback.length})` },
          { key: "announcements" as const, label: `Announcements (${announcements.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => { setActiveTab(tab.key); setFormError(""); }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${activeTab === tab.key ? "bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs" : "text-slate-600 dark:text-slate-400"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl bg-white dark:bg-slate-800 p-8 text-center text-sm text-slate-500 border border-slate-200 dark:border-slate-700">Loading...</div>
      ) : (
        <>
          {activeTab === "lesson-plans" && (
            <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
              {lessonPlans.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No lesson plans submitted yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700/70">
                      <tr className="text-left">
                        <th className="px-5">Title</th>
                        <th className="px-5">Teacher</th>
                        <th className="px-5">Class / Subject</th>
                        <th className="px-5">Term / Week</th>
                        <th className="px-5">Status</th>
                        <th className="px-5">Review &amp; Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {lessonPlans.map((lp) => (
                        <tr key={lp.lesson_plan_id}>
                          <td className="px-5 text-sm font-semibold">{lp.title}</td>
                          <td className="px-5 text-xs">{lp.teacher?.user?.full_name || "Teacher"}</td>
                          <td className="px-5 text-xs">{lp.class_subject?.school_class?.class_name || ""} · {lp.class_subject?.subject?.subject_name || ""}</td>
                          <td className="px-5 text-xs">{lp.term} {lp.week_number ? `W${lp.week_number}` : ""}</td>
                          <td className="px-5">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${lp.status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : lp.status === "REJECTED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>
                              {lp.status}
                            </span>
                          </td>
                          <td className="px-5">
                            {lp.status === "PENDING" ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Comments..."
                                  value={reviewComments[lp.lesson_plan_id] || ""}
                                  onChange={(e) => setReviewComments(prev => ({ ...prev, [lp.lesson_plan_id]: e.target.value }))}
                                  className="rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1 text-xs w-36"
                                />
                                <button disabled={submitting} onClick={() => handleReviewLessonPlan(lp.lesson_plan_id, "APPROVED")} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">Approve</button>
                                <button disabled={submitting} onClick={() => handleReviewLessonPlan(lp.lesson_plan_id, "REJECTED")} className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">Reject</button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">{lp.review_comments || "Reviewed"}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "departments" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
                  <h2 className="text-slate-900 dark:text-white">Department Heads &amp; Performance</h2>
                </div>
                <div className="p-4 space-y-2.5">
                  {deptHeads.map((dh: any, i: number) => (
                    <div key={dh.dept_head_id || i} className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-sm">{dh.user?.full_name || "Head"}</p>
                        <p className="text-slate-500">{dh.department || "Unassigned"} · {dh.employee_id}</p>
                      </div>
                      <span className="rounded-full bg-teal-50 text-teal-700 px-2.5 py-0.5 font-semibold">ACTIVE</span>
                    </div>
                  ))}
                  {deptPerf.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                      <p className="text-xs font-semibold text-slate-500 mb-2">Department Metrics</p>
                      {deptPerf.map((dp: any, idx: number) => (
                        <div key={idx} className="flex justify-between text-xs py-1">
                          <span>{dp.department || dp.name}</span>
                          <span className="font-semibold text-teal-700">{dp.average_score ?? dp.pass_rate ?? 0}%</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <form onSubmit={handleTeacherEvaluation} noValidate className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700 space-y-3">
                <h2 className="text-slate-900 dark:text-white">Conduct Teacher Evaluation</h2>
                {formError && <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{formError}</div>}
                <div>
                  <label className="block text-xs font-semibold mb-1">Teacher *</label>
                  <select value={evalForm.teacher_id} onChange={e => setEvalForm({ ...evalForm, teacher_id: e.target.value })} onBlur={() => handleEvalBlur("teacher_id")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm">
                    <option value="">Select Teacher</option>
                    {teachers.map((tc: any) => (
                      <option key={tc.teacher_id} value={tc.teacher_id}>{tc.user?.full_name || tc.full_name}</option>
                    ))}
                  </select>
                  {evalErrors.teacher_id && <p className="mt-1 text-xs text-rose-600">{evalErrors.teacher_id}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Rating (1-5)</label>
                    <input type="number" min={1} max={5} value={evalForm.rating} onChange={e => setEvalForm({ ...evalForm, rating: e.target.value })} onBlur={() => handleEvalBlur("rating")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                    {evalErrors.rating && <p className="mt-1 text-xs text-rose-600">{evalErrors.rating}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Term</label>
                    <select value={evalForm.term} onChange={e => setEvalForm({ ...evalForm, term: e.target.value })} onBlur={() => handleEvalBlur("term")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm">
                      <option value="Term 1">Term 1</option>
                      <option value="Term 2">Term 2</option>
                    </select>
                    {evalErrors.term && <p className="mt-1 text-xs text-rose-600">{evalErrors.term}</p>}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Evaluation Comments *</label>
                  <textarea rows={3} value={evalForm.comments} onChange={e => setEvalForm({ ...evalForm, comments: e.target.value })} onBlur={() => handleEvalBlur("comments")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {evalErrors.comments && <p className="mt-1 text-xs text-rose-600">{evalErrors.comments}</p>}
                </div>
                <button type="submit" disabled={submitting} className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
                  Submit Evaluation
                </button>
              </form>
            </div>
          )}

          {activeTab === "parents" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <form onSubmit={handleScheduleConference} noValidate className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700 space-y-3">
                <h2 className="text-slate-900 dark:text-white">Schedule Parent-Teacher Conference</h2>
                {formError && <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{formError}</div>}
                <div>
                  <label className="block text-xs font-semibold mb-1">Conference Title *</label>
                  <input type="text" value={confForm.title} onChange={e => setConfForm({ ...confForm, title: e.target.value })} onBlur={() => handleConfBlur("title")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {confErrors.title && <p className="mt-1 text-xs text-rose-600">{confErrors.title}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Date *</label>
                    <input type="date" value={confForm.scheduled_date} onChange={e => setConfForm({ ...confForm, scheduled_date: e.target.value })} onBlur={() => handleConfBlur("scheduled_date")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                    {confErrors.scheduled_date && <p className="mt-1 text-xs text-rose-600">{confErrors.scheduled_date}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Start Time</label>
                    <input type="time" value={confForm.start_time} onChange={e => setConfForm({ ...confForm, start_time: e.target.value })} onBlur={() => handleConfBlur("start_time")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                    {confErrors.start_time && <p className="mt-1 text-xs text-rose-600">{confErrors.start_time}</p>}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Location</label>
                  <input type="text" value={confForm.location} onChange={e => setConfForm({ ...confForm, location: e.target.value })} onBlur={() => handleConfBlur("location")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {confErrors.location && <p className="mt-1 text-xs text-rose-600">{confErrors.location}</p>}
                </div>
                <button type="submit" disabled={submitting} className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white">Schedule Conference</button>
              </form>

              <form onSubmit={handleSendParentAlert} noValidate className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700 space-y-3">
                <h2 className="text-slate-900 dark:text-white">Send Academic Alert to Parents</h2>
                <div>
                  <label className="block text-xs font-semibold mb-1">Alert Title *</label>
                  <input type="text" value={alertForm.title} onChange={e => setAlertForm({ ...alertForm, title: e.target.value })} onBlur={() => handleAlertBlur("title")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {alertErrors.title && <p className="mt-1 text-xs text-rose-600">{alertErrors.title}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Message *</label>
                  <textarea rows={3} value={alertForm.message} onChange={e => setAlertForm({ ...alertForm, message: e.target.value })} onBlur={() => handleAlertBlur("message")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {alertErrors.message && <p className="mt-1 text-xs text-rose-600">{alertErrors.message}</p>}
                </div>
                <button type="submit" disabled={submitting} className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white">Send Parent Alert</button>
              </form>
            </div>
          )}

          {activeTab === "announcements" && (
            <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
              <form onSubmit={handlePostAnnouncement} noValidate className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700 space-y-3">
                <h2 className="text-slate-900 dark:text-white">Post Academic Announcement</h2>
                {formError && <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{formError}</div>}
                <div>
                  <label className="block text-xs font-semibold mb-1">Title *</label>
                  <input type="text" value={annForm.title} onChange={e => setAnnForm({ ...annForm, title: e.target.value })} onBlur={() => handleAnnBlur("title")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {annErrors.title && <p className="mt-1 text-xs text-rose-600">{annErrors.title}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Audience</label>
                  <select value={annForm.target_audience} onChange={e => setAnnForm({ ...annForm, target_audience: e.target.value })} onBlur={() => handleAnnBlur("target_audience")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm">
                    <option value="ALL">All</option>
                    <option value="TEACHERS">Teachers</option>
                    <option value="STUDENTS">Students</option>
                    <option value="PARENTS">Parents</option>
                  </select>
                  {annErrors.target_audience && <p className="mt-1 text-xs text-rose-600">{annErrors.target_audience}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Content *</label>
                  <textarea rows={3} value={annForm.content} onChange={e => setAnnForm({ ...annForm, content: e.target.value })} onBlur={() => handleAnnBlur("content")} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm" />
                  {annErrors.content && <p className="mt-1 text-xs text-rose-600">{annErrors.content}</p>}
                </div>
                <button type="submit" disabled={submitting} className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white">Publish Announcement</button>
              </form>

              <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700">
                {announcements.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">No announcements posted yet.</div>
                ) : (
                  announcements.map((a: any, i: number) => (
                    <div key={a.announcement_id || i} className="p-4">
                      <p className="text-sm font-semibold">{a.title}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{a.content}</p>
                      <p className="text-[11px] text-slate-400 mt-1">{a.target_audience} · {a.created_at ? new Date(a.created_at).toLocaleDateString() : ""}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
