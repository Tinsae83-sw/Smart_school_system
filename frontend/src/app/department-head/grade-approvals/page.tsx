"use client";

import React, { useEffect, useState } from "react";
import { DEPARTMENT_HEAD_API_BASE as API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";

type GradeApproval = {
  id: number;
  notification_id: number;
  title: string;
  content: string;
  submitted_at: string;
  class_id?: number;
  class_name: string;
  subject_name: string;
  class_subject_id?: number;
  teacher_id?: number;
  teacher_name: string;
  assessment_type: string;
  student_count: number;
  mark_value: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  review_comments?: string;
  reviewed_at?: string;
  reviewed_by?: string;
};

type StudentScore = {
  student_id: number;
  student_name: string;
  student_number: string;
  score: number | null;
  letter_grade: string;
  status?: string;
  remarks?: string;
};

type RosterData = {
  submission_id: number;
  class_name: string;
  subject_name: string;
  teacher_name: string;
  assessment_type: string;
  status: string;
  review_comments?: string;
  mark_value?: number;
  date?: string;
  roster: StudentScore[];
};

export default function GradeApprovalsPage() {
  const [submissions, setSubmissions] = useState<GradeApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("PENDING");
  const [searchTerm, setSearchTerm] = useState("");

  // Modal review state
  const [selectedSubmission, setSelectedSubmission] = useState<GradeApproval | null>(null);
  const [rosterData, setRosterData] = useState<RosterData | null>(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [reviewComments, setReviewComments] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const getAuthToken = () => {
    return getToken("DEPARTMENT_HEAD") || localStorage.getItem("dept_head_token") || localStorage.getItem("token") || "";
  };

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  async function fetchSubmissions() {
    setLoading(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API_BASE}/grade-approvals?status=${statusFilter}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      if (res.ok) {
        const data = await res.json();
        setSubmissions(Array.isArray(data) ? data : []);
      } else {
        setSubmissions([]);
      }
    } catch (error) {
      console.error("Error fetching grade approval submissions:", error);
      setSubmissions([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSubmissions();
  }, [statusFilter]);

  async function openReviewModal(sub: GradeApproval) {
    setSelectedSubmission(sub);
    setReviewComments(sub.review_comments || "");
    setRosterLoading(true);
    setRosterData(null);

    try {
      const token = getAuthToken();
      const res = await fetch(`${API_BASE}/grade-approvals/${sub.id}/roster`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      if (res.ok) {
        const data = await res.json();
        setRosterData(data);
      } else {
        showToast("Could not load student scores roster", "error");
      }
    } catch (err) {
      console.error("Error loading roster:", err);
      showToast("Error loading student scores roster", "error");
    } finally {
      setRosterLoading(false);
    }
  }

  async function handleReview(status: "APPROVED" | "REJECTED") {
    if (!selectedSubmission) return;
    setSubmittingReview(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API_BASE}/grade-approvals/${selectedSubmission.id}/review`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status,
          review_comments: reviewComments,
        }),
      });

      if (res.ok) {
        showToast(
          status === "APPROVED"
            ? "Grades successfully approved! Teacher has been notified."
            : "Grades returned to teacher for revision with your feedback.",
          "success"
        );
        setSelectedSubmission(null);
        setRosterData(null);
        fetchSubmissions();
      } else {
        const err = await res.json();
        showToast(err.error || "Failed to update review status", "error");
      }
    } catch (err: any) {
      showToast(err.message || "Failed to update review status", "error");
    } finally {
      setSubmittingReview(false);
    }
  }

  // Filtered submissions
  const filteredSubmissions = submissions.filter((s) => {
    const q = searchTerm.toLowerCase();
    return (
      s.teacher_name?.toLowerCase().includes(q) ||
      s.class_name?.toLowerCase().includes(q) ||
      s.subject_name?.toLowerCase().includes(q) ||
      s.assessment_type?.toLowerCase().includes(q)
    );
  });

  // Calculate roster stats
  const validScores = (rosterData?.roster || [])
    .map((r) => r.score)
    .filter((s): s is number => s !== null && !isNaN(s));
  const avgScore = validScores.length > 0 ? (validScores.reduce((a, b) => a + b, 0) / validScores.length).toFixed(1) : "N/A";
  const maxScore = validScores.length > 0 ? Math.max(...validScores) : "N/A";
  const minScore = validScores.length > 0 ? Math.min(...validScores) : "N/A";
  const passingCount = (rosterData?.roster || []).filter((r) => (r.score ?? 0) >= 50).length;

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-2xl px-5 py-3.5 text-sm font-semibold shadow-xl border transition-all animate-bounce ${
            toast.type === "success"
              ? "bg-emerald-600 text-white border-emerald-500 shadow-emerald-500/20"
              : "bg-red-600 text-white border-red-500 shadow-red-500/20"
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Grade Approvals
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Review, approve, or return student assessment & attendance marks submitted by department teachers
          </p>
        </div>
        <button
          onClick={fetchSubmissions}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 shadow-sm transition"
        >
          <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </button>
      </div>

      {/* Status Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl">
          {[
            { id: "PENDING", label: "Pending Approval", color: "text-amber-600 dark:text-amber-400" },
            { id: "APPROVED", label: "Approved", color: "text-emerald-600 dark:text-emerald-400" },
            { id: "REJECTED", label: "Returned / Rejected", color: "text-red-600 dark:text-red-400" },
            { id: "ALL", label: "All Submissions", color: "text-slate-600 dark:text-slate-400" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id as any)}
              className={`px-4 py-2 text-xs font-semibold rounded-xl transition ${
                statusFilter === tab.id
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <input
            type="text"
            placeholder="Search by teacher, class, subject..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 shadow-sm"
          />
        </div>
      </div>

      {/* Submissions List Table */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center">
            <div className="w-10 h-10 border-4 border-teal-200 border-t-teal-600 rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-slate-500 dark:text-slate-400">Loading grade approval requests...</p>
          </div>
        ) : filteredSubmissions.length === 0 ? (
          <div className="py-20 text-center">
            <div className="w-12 h-12 bg-slate-100 dark:bg-slate-700 rounded-2xl flex items-center justify-center mx-auto mb-3 text-slate-400">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">No Grade Submissions Found</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {statusFilter === "PENDING"
                ? "There are no grade approval requests awaiting your review right now."
                : `No submissions found under "${statusFilter}".`}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
              <thead className="bg-slate-50 dark:bg-slate-700/50">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Teacher</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Class & Subject</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Assessment Type</th>
                  <th className="px-5 py-3.5 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Students</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Submitted Date</th>
                  <th className="px-5 py-3.5 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {filteredSubmissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/40 transition">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 flex items-center justify-center font-bold text-xs">
                          {sub.teacher_name?.charAt(0) || "T"}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">{sub.teacher_name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Department Teacher</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{sub.class_name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{sub.subject_name}</p>
                    </td>
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                        {sub.assessment_type}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-center">
                      <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                        {sub.student_count || "-"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500 dark:text-slate-400">
                      {sub.submitted_at ? new Date(sub.submitted_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-"}
                    </td>
                    <td className="px-5 py-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                          sub.status === "APPROVED"
                            ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                            : sub.status === "REJECTED"
                            ? "bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800"
                            : "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            sub.status === "APPROVED"
                              ? "bg-emerald-500"
                              : sub.status === "REJECTED"
                              ? "bg-red-500"
                              : "bg-amber-500"
                          }`}
                        />
                        {sub.status === "APPROVED" ? "Approved" : sub.status === "REJECTED" ? "Rejected" : "Pending Approval"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => openReviewModal(sub)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                        Review Grades
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {selectedSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 max-w-4xl w-full p-6 shadow-2xl space-y-6 my-8 animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-700 pb-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                  Grade Approval Review
                </span>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {selectedSubmission.class_name} · {selectedSubmission.subject_name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Submitted by <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedSubmission.teacher_name}</span> · Assessment Type: <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedSubmission.assessment_type}</span>
                </p>
              </div>
              <button
                onClick={() => setSelectedSubmission(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-700/50 rounded-2xl border border-slate-100 dark:border-slate-700">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Enrolled Students</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">{rosterData?.roster?.length || selectedSubmission.student_count}</p>
              </div>
              <div className="p-3 bg-teal-50 dark:bg-teal-900/20 rounded-2xl border border-teal-100 dark:border-teal-800/40">
                <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">Class Average</p>
                <p className="text-lg font-bold text-teal-900 dark:text-teal-200 mt-0.5">{avgScore} pts</p>
              </div>
              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-2xl border border-blue-100 dark:border-blue-800/40">
                <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">Highest Score</p>
                <p className="text-lg font-bold text-blue-900 dark:text-blue-200 mt-0.5">{maxScore} pts</p>
              </div>
              <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-2xl border border-emerald-100 dark:border-emerald-800/40">
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Passing (≥50%)</p>
                <p className="text-lg font-bold text-emerald-900 dark:text-emerald-200 mt-0.5">{passingCount} students</p>
              </div>
            </div>

            {/* Roster Table */}
            <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
              <div className="p-3 bg-slate-50 dark:bg-slate-700/50 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Student Score Roster
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Total marks entered for approval
                </span>
              </div>
              <div className="max-h-64 overflow-y-auto">
                {rosterLoading ? (
                  <div className="py-12 text-center">
                    <div className="w-8 h-8 border-3 border-teal-200 border-t-teal-600 rounded-full animate-spin mx-auto mb-2" />
                    <p className="text-xs text-slate-500">Loading student marks...</p>
                  </div>
                ) : (rosterData?.roster || []).length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No individual student mark records found for this class.
                  </div>
                ) : (
                  <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700 text-xs">
                    <thead className="bg-slate-50/50 dark:bg-slate-800">
                      <tr>
                        <th className="px-4 py-2.5 text-left font-semibold text-slate-500">#</th>
                        <th className="px-4 py-2.5 text-left font-semibold text-slate-500">Student Name</th>
                        <th className="px-4 py-2.5 text-left font-semibold text-slate-500">Student ID</th>
                        <th className="px-4 py-2.5 text-center font-semibold text-slate-500">Score</th>
                        <th className="px-4 py-2.5 text-center font-semibold text-slate-500">Grade</th>
                        {selectedSubmission.assessment_type === "ATTENDANCE" && (
                          <th className="px-4 py-2.5 text-center font-semibold text-slate-500">Status</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {rosterData!.roster.map((st, i) => (
                        <tr key={st.student_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-700/30">
                          <td className="px-4 py-2.5 text-slate-400">{i + 1}</td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">{st.student_name}</td>
                          <td className="px-4 py-2.5 text-slate-500">{st.student_number}</td>
                          <td className="px-4 py-2.5 text-center font-bold text-slate-900 dark:text-white">
                            {st.score !== null ? st.score : "-"}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <span className={`px-2 py-0.5 rounded font-bold ${
                              st.letter_grade === "A" ? "bg-emerald-100 text-emerald-700" :
                              st.letter_grade === "B" ? "bg-blue-100 text-blue-700" :
                              st.letter_grade === "C" ? "bg-amber-100 text-amber-700" :
                              "bg-red-100 text-red-700"
                            }`}>
                              {st.letter_grade || "-"}
                            </span>
                          </td>
                          {selectedSubmission.assessment_type === "ATTENDANCE" && (
                            <td className="px-4 py-2.5 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                st.status === "PRESENT" ? "bg-emerald-100 text-emerald-700" :
                                st.status === "LATE" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"
                              }`}>
                                {st.status || "ABSENT"}
                              </span>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Department Head Feedback / Review Notes */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Department Head Review Feedback / Notes
              </label>
              <textarea
                rows={3}
                placeholder="Add optional notes for the teacher, or detail reasons if requesting revisions..."
                value={reviewComments}
                onChange={(e) => setReviewComments(e.target.value)}
                className="w-full text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50 p-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {/* Modal Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setSelectedSubmission(null)}
                className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 transition"
              >
                Close
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={submittingReview}
                  onClick={() => handleReview("REJECTED")}
                  className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800 transition disabled:opacity-50"
                >
                  {submittingReview ? "Processing..." : "Request Revision / Return"}
                </button>

                <button
                  type="button"
                  disabled={submittingReview}
                  onClick={() => handleReview("APPROVED")}
                  className="px-6 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20 transition disabled:opacity-50 flex items-center gap-2"
                >
                  {submittingReview ? (
                    "Processing..."
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Approve Grades
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
