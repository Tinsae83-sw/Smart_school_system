"use client";

import { useCallback, useEffect, useState } from "react";
import { ptsaFetch } from "@/lib/api";
import { toast } from "@/components/Toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type Grievance = {
  grievance_id: number;
  category: string;
  subject?: string;
  description: string;
  priority?: string;
  status: string;
  submitted_date: string;
  resolved_date?: string | null;
  submitted_by: string;
  anonymous: boolean;
  resolution_notes?: string | null;
  escalated_to?: string | null;
  escalated_date?: string | null;
};

export default function GrievancesPage() {
  const { language } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [escalatingItem, setEscalatingItem] = useState<Grievance | null>(null);
  const [escalateTarget, setEscalateTarget] = useState<"Principal" | "Woreda Education Office">("Principal");
  const [escalateNotes, setEscalateNotes] = useState("");
  const [escalatingBusy, setEscalatingBusy] = useState(false);
  const [escalateErrors, setEscalateErrors] = useState<Record<string, string>>({});

  const loadGrievances = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await ptsaFetch("/grievances");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setLoadError(body.error || "Unable to load grievances.");
        return;
      }
      setGrievances(await res.json());
    } catch (error) {
      console.error("Error loading grievances:", error);
      setLoadError("Failed to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGrievances();
  }, [loadGrievances]);

  async function submitEscalation() {
    if (!escalatingItem) return;
    const rules: ValidationRules = {
      escalated_to: [v.enum(["Principal", "Woreda Education Office"], "Escalation target")],
      notes: [v.maxLength(1000, "Escalation notes")],
    };
    const { isValid, errors } = validateForm({ escalated_to: escalateTarget, notes: escalateNotes }, rules);
    if (!isValid) {
      setEscalateErrors(errors);
      return;
    }
    setEscalateErrors({});
    setEscalatingBusy(true);
    try {
      const res = await ptsaFetch(`/grievances/${escalatingItem.grievance_id}/escalate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          escalated_to: escalateTarget,
          notes: escalateNotes.trim() || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.grievanceEscalateFail);
        return;
      }
      setEscalatingItem(null);
      setEscalateNotes("");
      await loadGrievances();
      toast.success(t.grievanceEscalated);
    } catch (error) {
      console.error("Error escalating grievance:", error);
      toast.error(t.grievanceEscalateFail);
    } finally {
      setEscalatingBusy(false);
    }
  }

  const filteredGrievances = grievances.filter((g) => {
    if (selectedStatus !== "all") {
      const statusMap: Record<string, string[]> = {
        Pending: ["Pending", "PENDING"],
        In_Progress: ["In Progress", "UNDER_REVIEW"],
        Resolved: ["Resolved", "RESOLVED", "CLOSED"],
        Escalated: ["Escalated", "ESCALATED"],
      };
      if (!statusMap[selectedStatus]?.includes(g.status) && g.status !== selectedStatus) {
        return false;
      }
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        (g.subject || "").toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const statusCounts = {
    all: grievances.length,
    Pending: grievances.filter((g) => g.status === "Pending" || g.status === "PENDING").length,
    In_Progress: grievances.filter((g) => g.status === "In Progress" || g.status === "UNDER_REVIEW").length,
    Resolved: grievances.filter((g) => g.status === "Resolved" || g.status === "RESOLVED" || g.status === "CLOSED").length,
    Escalated: grievances.filter((g) => g.status === "Escalated" || g.status === "ESCALATED").length,
  };

  function statusBadgeClass(status: string): string {
    if (status === "Pending" || status === "PENDING") {
      return "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
    }
    if (status === "In Progress" || status === "UNDER_REVIEW") {
      return "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300";
    }
    if (status === "Resolved" || status === "RESOLVED" || status === "CLOSED") {
      return "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
    }
    return "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300";
  }

  function statusText(status: string): string {
    if (status === "PENDING" || status === "Pending") return t.statusPending;
    if (status === "UNDER_REVIEW" || status === "In Progress") return t.statusInProgress;
    if (status === "RESOLVED" || status === "Resolved" || status === "CLOSED") return t.statusResolved;
    if (status === "ESCALATED" || status === "Escalated") return t.statusEscalated;
    return status;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.grievTitle}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.grievSubtitle}</p>
      </div>

      {loadError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-900/20 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <span>{loadError}</span>
          <button onClick={loadGrievances} className="font-semibold underline">
            {t.retry}
          </button>
        </div>
      )}

      {/* Status Filter & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {Object.keys(statusCounts).map((status) => (
            <button
              key={status}
              onClick={() => setSelectedStatus(status)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition ${
                selectedStatus === status
                  ? "bg-teal-600 text-white"
                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
              }`}
            >
              {status === "all"
                ? t.all
                : status === "Pending"
                ? t.statusPending
                : status === "In_Progress"
                ? t.statusInProgress
                : status === "Resolved"
                ? t.statusResolved
                : t.statusEscalated}{" "}
              ({statusCounts[status as keyof typeof statusCounts]})
            </button>
          ))}
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search grievances..."
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-teal-500 outline-none min-w-[200px]"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500 dark:text-slate-400">{t.loadingGrievances}</div>
        </div>
      ) : (
        <>
          {/* Summary Stats */}
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-5 shadow-sm border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t.totalLabelGriev}</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white mt-2">{statusCounts.all}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-5 shadow-sm border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t.statusPending}</p>
              <p className="text-3xl font-bold text-amber-600 mt-2">{statusCounts.Pending}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-5 shadow-sm border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t.statusInProgress}</p>
              <p className="text-3xl font-bold text-teal-600 mt-2">{statusCounts.In_Progress}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-5 shadow-sm border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t.statusResolved}</p>
              <p className="text-3xl font-bold text-emerald-600 mt-2">{statusCounts.Resolved}</p>
            </div>
          </div>

          {/* Grievances List */}
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.grievanceLog}</h2>
            <div className="space-y-3">
              {filteredGrievances.map((grievance) => (
                <div key={grievance.grievance_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-teal-300 dark:hover:border-teal-600 transition">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(grievance.status)}`}>
                          {statusText(grievance.status)}
                        </span>
                        <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                          {grievance.category}
                        </span>
                        {grievance.priority && (
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            grievance.priority === "URGENT" || grievance.priority === "HIGH"
                              ? "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                          }`}>
                            {grievance.priority}
                          </span>
                        )}
                        {grievance.anonymous && (
                          <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                            {t.anonymous}
                          </span>
                        )}
                      </div>
                      {grievance.subject && (
                        <p className="font-semibold text-slate-900 dark:text-white text-sm mb-1">{grievance.subject}</p>
                      )}
                      <p className="text-sm text-slate-600 dark:text-slate-300">{grievance.description}</p>

                      {grievance.resolution_notes && (
                        <div className="mt-3 p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-lg border border-emerald-100 dark:border-emerald-800">
                          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">{t.resolution}:</p>
                          <p className="text-sm text-emerald-800 dark:text-emerald-200 whitespace-pre-wrap">{grievance.resolution_notes}</p>
                        </div>
                      )}

                      {grievance.escalated_to && (
                        <div className="mt-2 p-2.5 bg-rose-50 dark:bg-rose-900/20 rounded-lg border border-rose-100 dark:border-rose-800">
                          <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                            {t.escalatedTo}: {grievance.escalated_to}
                            {grievance.escalated_date ? ` ${t.onDate} ${new Date(grievance.escalated_date).toLocaleDateString(dateLocale)}` : ""}
                          </p>
                        </div>
                      )}
                    </div>

                    {(grievance.status === "Pending" ||
                      grievance.status === "PENDING" ||
                      grievance.status === "In Progress" ||
                      grievance.status === "UNDER_REVIEW") && (
                      <button
                        onClick={() => {
                          setEscalatingItem(grievance);
                          setEscalateTarget("Principal");
                          setEscalateNotes("");
                          setEscalateErrors({});
                        }}
                        className="shrink-0 rounded-lg bg-rose-50 dark:bg-rose-900/30 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition"
                      >
                        {t.escalate}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                    <p className="text-xs text-slate-400">
                      {t.submittedLabel}: {new Date(grievance.submitted_date).toLocaleDateString(dateLocale)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {grievance.anonymous ? t.anonymous : `${t.byLabel}: ${grievance.submitted_by}`}
                    </p>
                  </div>
                </div>
              ))}
              {filteredGrievances.length === 0 && (
                <p className="text-sm text-slate-400">{t.noGrievances}</p>
              )}
            </div>
          </div>
        </>
      )}

      {/* Escalate Grievance Modal */}
      {escalatingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => !escalatingBusy && setEscalatingItem(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t.escalate}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {escalatingItem.subject || escalatingItem.description.slice(0, 80)}
            </p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Escalation Target
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["Principal", "Woreda Education Office"] as const).map((target) => (
                    <button
                      key={target}
                      type="button"
                      onClick={() => setEscalateTarget(target)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        escalateTarget === target
                          ? "border-teal-600 bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300"
                          : "border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {target}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Escalation Notes (optional)
                </label>
                <textarea
                  rows={3}
                  value={escalateNotes}
                  onChange={(e) => setEscalateNotes(e.target.value)}
                  placeholder="Provide context for escalation..."
                  className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:outline-none resize-none ${escalateErrors.notes ? "border-red-400 focus:border-red-500" : "border-slate-200 dark:border-slate-600 focus:border-teal-500"}`}
                />
                {escalateErrors.notes && <p className="mt-1 text-xs text-red-600">{escalateErrors.notes}</p>}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setEscalatingItem(null)}
                disabled={escalatingBusy}
                className="rounded-xl border border-slate-200 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                onClick={submitEscalation}
                disabled={escalatingBusy}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {escalatingBusy ? t.saving : t.escalate}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
