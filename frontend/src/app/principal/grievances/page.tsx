"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { principalTranslations } from "@/translations/principal";
import { principalApi } from "@/lib/api";
import { triggerPrincipalNotificationRefresh } from "@/lib/principalValidation";
import { v, validateField } from "@/lib/validation";

type Grievance = {
  grievance_id: number;
  complainant_name: string;
  complainant_type: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  submitted_date: string;
  resolution?: string;
  resolved_date?: string;
};

type DisciplineRecord = {
  record_id: number;
  student_name: string;
  student_id: string;
  infraction: string;
  description: string;
  severity: string;
  action_taken: string;
  action_date: string;
  reported_by: string;
  status: string;
};

type LeaveRequest = {
  leave_id: number;
  leave_type: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: string;
  rejection_reason?: string;
  user?: { full_name: string; role: string; email: string } | null;
};

type StaffTransfer = {
  transfer_id: number;
  transfer_type: string;
  from_department?: string;
  to_department?: string;
  from_school?: string;
  to_school?: string;
  effective_date: string;
  reason: string;
  status: string;
  user?: { full_name: string; role: string; email: string } | null;
};

export default function GrievancesPage() {
  const { language } = useLanguage();
  const t = principalTranslations[language];
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [disciplineRecords, setDisciplineRecords] = useState<DisciplineRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [transfers, setTransfers] = useState<StaffTransfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"grievances" | "discipline" | "leave" | "transfers">("grievances");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [selectedGrievance, setSelectedGrievance] = useState<Grievance | null>(null);
  const [escalatingGrievance, setEscalatingGrievance] = useState<Grievance | null>(null);
  const [escalationError, setEscalationError] = useState("");
  const [resolutionForm, setResolutionForm] = useState({ resolution: "" });
  const [resolutionError, setResolutionError] = useState("");
  const [rejectingLeave, setRejectingLeave] = useState<LeaveRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionError, setRejectionError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Shared validators for blur checks on the resolution / rejection textareas.
  const resolutionValidators = [v.required("Resolution"), v.minLength(5, "Resolution"), v.maxLength(5000, "Resolution")];
  const rejectionValidators = [v.required("Rejection reason"), v.minLength(3, "Rejection reason"), v.maxLength(1000, "Rejection reason")];
  const fetchDataRef = useRef<{ isFetching: boolean }>({ isFetching: false });

  const fetchData = useCallback(async () => {
    if (fetchDataRef.current.isFetching) return;
    fetchDataRef.current.isFetching = true;
    setLoading(true);

    try {
      const [grievancesRes, disciplineRes, leaveRes, transfersRes] = await Promise.all([
        principalApi.get("/grievances"),
        principalApi.get("/discipline"),
        principalApi.get("/staff/leave"),
        principalApi.get("/staff/transfers"),
      ]);

      if (grievancesRes.ok) setGrievances(await grievancesRes.json());
      if (disciplineRes.ok) setDisciplineRecords(await disciplineRes.json());
      if (leaveRes.ok) setLeaveRequests(await leaveRes.json());
      if (transfersRes.ok) setTransfers(await transfersRes.json());
    } catch (error) {
      console.error(error);
      setStatusMessage({
        type: "error",
        message: language === "am" ? "መረጃውን መጫን አልተቻለም።" : "Failed to load data.",
      });
    } finally {
      setLoading(false);
      fetchDataRef.current.isFetching = false;
    }
  }, [language]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function handleResolveGrievance(grievance: Grievance) {
    setSelectedGrievance(grievance);
    setResolutionForm({ resolution: grievance.resolution || "" });
    setResolutionError("");
    setShowModal(true);
  }

  async function handleSubmitResolution(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = resolutionForm.resolution.trim();
    const sharedResolutionErr = validateField(trimmed, resolutionValidators);
    if (sharedResolutionErr) {
      setResolutionError(sharedResolutionErr);
      return;
    }
    if (!selectedGrievance || isSubmitting) return;
    setIsSubmitting(true);

    try {
      const res = await principalApi.put(`/grievances/${selectedGrievance.grievance_id}/resolve`, {
        resolution: trimmed,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({
          type: "success",
          message: language === "am" ? "ቅሬታው በተሳካ ሁኔታ ተፈትቷል።" : "Grievance resolved successfully.",
        });
        setShowModal(false);
        setSelectedGrievance(null);
        triggerPrincipalNotificationRefresh();
        await fetchData();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to resolve grievance." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to resolve grievance." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleEscalateGrievance() {
    if (!escalatingGrievance || isSubmitting) return;
    setIsSubmitting(true);
    setEscalationError("");

    try {
      const res = await principalApi.put(`/grievances/${escalatingGrievance.grievance_id}/escalate`);
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "Grievance escalated to Woreda successfully." });
        setEscalatingGrievance(null);
        triggerPrincipalNotificationRefresh();
        await fetchData();
      } else {
        setEscalationError(data.error || "Failed to escalate grievance.");
      }
    } catch {
      setEscalationError("Failed to escalate grievance.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function closeEscalationModal() {
    if (isSubmitting) return;
    setEscalatingGrievance(null);
    setEscalationError("");
  }

  async function handleDisciplineDecision(recordId: number, approval: boolean) {
    if (!confirm(`Are you sure you want to ${approval ? "approve" : "cancel"} this disciplinary action?`)) return;
    setIsSubmitting(true);
    try {
      const res = await principalApi.put(`/discipline/${recordId}/approve`, { approval });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({
          type: "success",
          message: `Disciplinary action ${approval ? "approved" : "cancelled"} successfully.`,
        });
        triggerPrincipalNotificationRefresh();
        await fetchData();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to update disciplinary action." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to update disciplinary action." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleApproveLeave(leaveId: number) {
    if (!confirm("Approve this leave request?")) return;
    setIsSubmitting(true);
    try {
      const res = await principalApi.put(`/staff/leave/${leaveId}/approve`, { approval: true });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "Leave request approved successfully." });
        triggerPrincipalNotificationRefresh();
        await fetchData();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to approve leave request." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to approve leave request." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRejectLeaveSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = rejectionReason.trim();
    const sharedRejectionErr = validateField(trimmed, rejectionValidators);
    if (sharedRejectionErr) {
      setRejectionError(sharedRejectionErr);
      return;
    }
    if (!rejectingLeave || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await principalApi.put(`/staff/leave/${rejectingLeave.leave_id}/approve`, {
        approval: false,
        rejection_reason: trimmed,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "Leave request rejected successfully." });
        setRejectingLeave(null);
        setRejectionReason("");
        triggerPrincipalNotificationRefresh();
        await fetchData();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to reject leave request." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to reject leave request." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleTransferDecision(transferId: number, approval: boolean) {
    if (!confirm(`Are you sure you want to ${approval ? "approve" : "reject"} this staff transfer?`)) return;
    setIsSubmitting(true);
    try {
      const res = await principalApi.put(`/staff/transfers/${transferId}/approve`, { approval });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({
          type: "success",
          message: `Staff transfer ${approval ? "approved" : "rejected"} successfully.`,
        });
        triggerPrincipalNotificationRefresh();
        await fetchData();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to update staff transfer." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to update staff transfer." });
    } finally {
      setIsSubmitting(false);
    }
  }

  function getLabel(value: string) {
    if (language === "en") return value.replaceAll("_", " ");
    const labels: Record<string, string> = {
      HIGH: "ከፍተኛ",
      MEDIUM: "መካከለኛ",
      LOW: "ዝቅተኛ",
      RESOLVED: "የተፈታ",
      IN_PROGRESS: "በሂደት ላይ",
      PENDING: "በመጠባበቅ ላይ",
      CLOSED: "የተዘጋ",
      ACTIVE: "ንቁ",
    };
    return labels[value] || value.replaceAll("_", " ");
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.grievancesTitle}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {t.grievancesSubtitle} &amp; Staff Leave / Transfer Approvals
        </p>
      </div>

      {statusMessage && (
        <div
          className={`mb-6 rounded-xl px-4 py-3 text-sm ${
            statusMessage.type === "success"
              ? "bg-orange-50 dark:bg-orange-900/30 text-orange-800 dark:text-orange-300 border border-orange-200 dark:border-orange-800"
              : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
          }`}
        >
          {statusMessage.message}
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="mb-5 inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 p-1 border border-slate-200 dark:border-slate-700 overflow-x-auto">
        {[
          { key: "grievances" as const, label: `${t.grievancesTab} (${grievances.length})` },
          { key: "discipline" as const, label: `${t.disciplineRecords} (${disciplineRecords.length})` },
          { key: "leave" as const, label: `Leave Requests (${leaveRequests.length})` },
          { key: "transfers" as const, label: `Staff Transfers (${transfers.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              activeTab === tab.key
                ? "bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400 shadow-sm border border-slate-200 dark:border-slate-700">
          {t.loadingPage}
        </div>
      ) : (
        <>
          {activeTab === "grievances" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="p-6 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.grievancesTab}</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t.complaintsSubtitle}</p>
              </div>
              {grievances.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.noGrievances}</div>
              ) : (
                <table className="min-w-full">
                  <thead className="bg-slate-50 dark:bg-slate-700">
                    <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="px-6 py-3">{t.complainant}</th>
                      <th className="px-6 py-3">{t.type}</th>
                      <th className="px-6 py-3">{t.subject}</th>
                      <th className="px-6 py-3">{t.category}</th>
                      <th className="px-6 py-3">{t.priority}</th>
                      <th className="px-6 py-3">{t.submittedDate}</th>
                      <th className="px-6 py-3">{t.status}</th>
                      <th className="px-6 py-3">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {grievances.map((grievance) => (
                      <tr key={grievance.grievance_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                        <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{grievance.complainant_name}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{grievance.complainant_type}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{grievance.subject}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{grievance.category}</td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                              grievance.priority === "HIGH"
                                ? "bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300"
                                : grievance.priority === "MEDIUM"
                                ? "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
                                : "bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300"
                            }`}
                          >
                            {getLabel(grievance.priority)}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                          {new Date(grievance.submitted_date).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                              grievance.status === "RESOLVED"
                                ? "bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300"
                                : grievance.status === "ESCALATED"
                                ? "bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300"
                                : grievance.status === "IN_PROGRESS"
                                ? "bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300"
                                : "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {getLabel(grievance.status)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            {grievance.status !== "RESOLVED" && (
                              <button
                                onClick={() => handleResolveGrievance(grievance)}
                                disabled={isSubmitting}
                                className="text-xs font-medium text-orange-600 hover:text-orange-700"
                              >
                                {t.resolve}
                              </button>
                            )}
                            {grievance.status !== "RESOLVED" && grievance.status !== "ESCALATED" && (
                              <button
                                onClick={() => {
                                  setEscalatingGrievance(grievance);
                                  setEscalationError("");
                                }}
                                disabled={isSubmitting}
                                className="text-xs font-medium text-rose-600 hover:text-rose-700"
                              >
                                Escalate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === "discipline" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="p-6 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.disciplineRecords}</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t.studentDisciplineSubtitle}</p>
              </div>
              {disciplineRecords.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.noDisciplineRecords}</div>
              ) : (
                <table className="min-w-full">
                  <thead className="bg-slate-50 dark:bg-slate-700">
                    <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="px-6 py-3">{t.student}</th>
                      <th className="px-6 py-3">{t.studentId}</th>
                      <th className="px-6 py-3">{t.infraction}</th>
                      <th className="px-6 py-3">{t.severity}</th>
                      <th className="px-6 py-3">{t.actionDate}</th>
                      <th className="px-6 py-3">{t.reportedBy}</th>
                      <th className="px-6 py-3">{t.status}</th>
                      <th className="px-6 py-3">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {disciplineRecords.map((record) => (
                      <tr key={record.record_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                        <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{record.student_name}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{record.student_id}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{record.infraction}</td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                              record.severity === "HIGH"
                                ? "bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300"
                                : record.severity === "MEDIUM"
                                ? "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
                                : "bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300"
                            }`}
                          >
                            {getLabel(record.severity)}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                          {new Date(record.action_date).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{record.reported_by}</td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                              record.status === "APPROVED" || record.status === "CLOSED"
                                ? "bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300"
                                : record.status === "PENDING"
                                ? "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
                                : "bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {getLabel(record.status)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {record.status === "PENDING" && (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleDisciplineDecision(record.record_id, true)}
                                disabled={isSubmitting}
                                className="text-xs font-medium text-orange-600 hover:text-orange-700"
                              >
                                {t.approve}
                              </button>
                              <button
                                onClick={() => handleDisciplineDecision(record.record_id, false)}
                                disabled={isSubmitting}
                                className="text-xs font-medium text-rose-600 hover:text-rose-700"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === "leave" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="p-6 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Staff Leave Requests</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Approve or reject senior staff &amp; teacher leave requests</p>
              </div>
              {leaveRequests.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">No leave requests found.</div>
              ) : (
                <table className="min-w-full">
                  <thead className="bg-slate-50 dark:bg-slate-700">
                    <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="px-6 py-3">Staff</th>
                      <th className="px-6 py-3">Leave Type</th>
                      <th className="px-6 py-3">Dates</th>
                      <th className="px-6 py-3">Days</th>
                      <th className="px-6 py-3">Reason</th>
                      <th className="px-6 py-3">{t.status}</th>
                      <th className="px-6 py-3">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {leaveRequests.map((reqItem) => (
                      <tr key={reqItem.leave_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                        <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">
                          {reqItem.user?.full_name || "Unknown"}
                          <span className="block text-xs text-slate-400">{reqItem.user?.role?.replaceAll("_", " ")}</span>
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{reqItem.leave_type}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                          {new Date(reqItem.start_date).toLocaleDateString()} – {new Date(reqItem.end_date).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{reqItem.total_days}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400 max-w-xs truncate">{reqItem.reason}</td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                              reqItem.status === "APPROVED"
                                ? "bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300"
                                : reqItem.status === "PENDING"
                                ? "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
                                : "bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            {reqItem.status}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {reqItem.status === "PENDING" && (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleApproveLeave(reqItem.leave_id)}
                                disabled={isSubmitting}
                                className="text-xs font-medium text-orange-600 hover:text-orange-700"
                              >
                                {t.approve}
                              </button>
                              <button
                                onClick={() => {
                                  setRejectingLeave(reqItem);
                                  setRejectionReason("");
                                  setRejectionError("");
                                }}
                                disabled={isSubmitting}
                                className="text-xs font-medium text-rose-600 hover:text-rose-700"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === "transfers" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="p-6 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Staff Transfers</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Review and approve department or school transfer requests</p>
              </div>
              {transfers.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">No staff transfer requests found.</div>
              ) : (
                <table className="min-w-full">
                  <thead className="bg-slate-50 dark:bg-slate-700">
                    <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="px-6 py-3">Staff</th>
                      <th className="px-6 py-3">Type</th>
                      <th className="px-6 py-3">From → To</th>
                      <th className="px-6 py-3">Effective Date</th>
                      <th className="px-6 py-3">Reason</th>
                      <th className="px-6 py-3">{t.status}</th>
                      <th className="px-6 py-3">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {transfers.map((tr) => (
                      <tr key={tr.transfer_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                        <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">
                          {tr.user?.full_name || "Unknown"}
                          <span className="block text-xs text-slate-400">{tr.user?.role?.replaceAll("_", " ")}</span>
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{tr.transfer_type.replaceAll("_", " ")}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                          {(tr.from_department || tr.from_school || "—")} → {(tr.to_department || tr.to_school || "—")}
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                          {new Date(tr.effective_date).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400 max-w-xs truncate">{tr.reason}</td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                              tr.status === "COMPLETED" || tr.status === "APPROVED"
                                ? "bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300"
                                : tr.status === "PENDING"
                                ? "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
                                : "bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            {tr.status}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {tr.status === "PENDING" && (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleTransferDecision(tr.transfer_id, true)}
                                disabled={isSubmitting}
                                className="text-xs font-medium text-orange-600 hover:text-orange-700"
                              >
                                {t.approve}
                              </button>
                              <button
                                onClick={() => handleTransferDecision(tr.transfer_id, false)}
                                disabled={isSubmitting}
                                className="text-xs font-medium text-rose-600 hover:text-rose-700"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </>
      )}

      {/* Escalation Confirmation Modal */}
      {escalatingGrievance && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={closeEscalationModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="escalate-grievance-title"
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-700">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300">
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="escalate-grievance-title" className="text-lg font-bold text-slate-900 dark:text-white">
                  Escalate grievance to Woreda?
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  This will mark the grievance as escalated and send it for external review.
                </p>
              </div>
              <button
                type="button"
                onClick={closeEscalationModal}
                disabled={isSubmitting}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                aria-label="Close escalation dialog"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{escalatingGrievance.subject}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {escalatingGrievance.complainant_name} · {escalatingGrievance.complainant_type}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
                    {getLabel(escalatingGrievance.priority)}
                  </span>
                </div>
                <p className="mt-3 line-clamp-3 text-sm text-slate-600 dark:text-slate-300">{escalatingGrievance.description}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-slate-50 px-3 py-2.5 dark:bg-slate-900/60">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Category</p>
                  <p className="mt-1 font-medium text-slate-700 dark:text-slate-200">{escalatingGrievance.category}</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2.5 dark:bg-slate-900/60">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Submitted</p>
                  <p className="mt-1 font-medium text-slate-700 dark:text-slate-200">
                    {new Date(escalatingGrievance.submitted_date).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                <svg className="mt-0.5 h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p>This action cannot be undone from the school portal.</p>
              </div>

              {escalationError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">
                  {escalationError}
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-200 px-6 py-4 sm:flex-row sm:justify-end dark:border-slate-700">
              <button
                type="button"
                onClick={closeEscalationModal}
                disabled={isSubmitting}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleEscalateGrievance}
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Escalating...
                  </>
                ) : (
                  "Yes, Escalate"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resolution Modal */}
      {showModal && selectedGrievance && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.resolveGrievance}</h2>
              <button
                onClick={() => {
                  setShowModal(false);
                  setSelectedGrievance(null);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                ✕
              </button>
            </div>

            <div className="mb-4 space-y-2">
              <p className="text-sm text-slate-900 dark:text-white font-medium">{selectedGrievance.complainant_name} — {selectedGrievance.subject}</p>
              <p className="text-sm text-slate-600 dark:text-slate-400">{selectedGrievance.description}</p>
            </div>

            <form onSubmit={handleSubmitResolution} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.resolution}</label>
                <textarea
                  rows={4}
                  required
                  value={resolutionForm.resolution}
                  onChange={(e) => {
                    setResolutionForm({ resolution: e.target.value });
                    if (resolutionError) setResolutionError("");
                  }}
                  onBlur={() => {
                    const msg = validateField(resolutionForm.resolution, resolutionValidators);
                    if (msg) setResolutionError(msg);
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  placeholder={t.enterResolution}
                />
                {resolutionError && <p className="mt-1 text-xs text-rose-600">{resolutionError}</p>}
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setSelectedGrievance(null);
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {isSubmitting ? t.submitting : t.submitResolution}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Leave Rejection Modal */}
      {rejectingLeave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Reject Leave Request</h2>
              <button onClick={() => setRejectingLeave(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleRejectLeaveSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Rejection Reason</label>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => {
                    setRejectionReason(e.target.value);
                    if (rejectionError) setRejectionError("");
                  }}
                  onBlur={() => {
                    const msg = validateField(rejectionReason, rejectionValidators);
                    if (msg) setRejectionError(msg);
                  }}
                  placeholder="Enter reason for rejecting leave request"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
                {rejectionError && <p className="mt-1 text-xs text-rose-600">{rejectionError}</p>}
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRejectingLeave(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {isSubmitting ? t.submitting : "Reject Leave"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
