"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { principalTranslations } from "@/translations/principal";
import { PRINCIPAL_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { v, validateField } from "@/lib/validation";

type AcademicReport = {
  report_id: number;
  report_type: string;
  title: string;
  description: string;
  generated_date: string;
  academic_year: string;
  data: any;
};

type ComplianceReport = {
  report_id: number;
  report_type: string;
  title: string;
  description: string;
  generated_date: string;
  status: string;
  submitted_date?: string;
};

type AuditLog = {
  log_id: number;
  action: string;
  performed_by: string;
  timestamp: string;
  details: string;
};

type AnnualReport = {
  report_id: number;
  academic_year: string;
  submitted_to_woreda: boolean;
  submission_date?: string;
  created_at: string;
  report_data: {
    enrollment?: number;
    staff_count?: number;
    budget_summary?: { total_amount?: number; spent_amount?: number } | null;
  };
};

type NationalExamReport = {
  exam_report_id: number;
  exam_name: string;
  academic_year: string;
  grade_level: number;
  total_candidates: number;
  passed_count: number;
  pass_rate: number;
};

export default function ReportsPage() {
  const { language } = useLanguage();
  const t = principalTranslations[language];
  const [academicReports, setAcademicReports] = useState<AcademicReport[]>([]);
  const [complianceReports, setComplianceReports] = useState<ComplianceReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [annualReports, setAnnualReports] = useState<AnnualReport[]>([]);
  const [nationalExamReports, setNationalExamReports] = useState<NationalExamReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"academic" | "compliance" | "annual" | "national" | "audit">("academic");
  const [annualYearInput, setAnnualYearInput] = useState("2025-2026");
  const [annualYearError, setAnnualYearError] = useState("");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const fetchReportsRef = useRef<{ isFetching: boolean }>({ isFetching: false });
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [showReportModal, setShowReportModal] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateRange, setDateRange] = useState({ start: "", end: "" });

  const fetchReports = useCallback(async () => {
    if (fetchReportsRef.current.isFetching) return;
    fetchReportsRef.current.isFetching = true;
    setLoading(true);

    try {
      const [academicRes, complianceRes, auditRes, annualRes, nationalRes] = await Promise.all([
        fetch(`${PRINCIPAL_API_BASE}/reports/academic`, {
          headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
        }),
        fetch(`${PRINCIPAL_API_BASE}/reports/compliance`, {
          headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
        }),
        fetch(`${PRINCIPAL_API_BASE}/reports/audit-logs`, {
          headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
        }),
        fetch(`${PRINCIPAL_API_BASE}/reports/annual`, {
          headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
        }),
        fetch(`${PRINCIPAL_API_BASE}/reports/national-exams`, {
          headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
        }),
      ]);

      if (academicRes.ok) setAcademicReports(await academicRes.json());
      if (complianceRes.ok) setComplianceReports(await complianceRes.json());
      if (auditRes.ok) setAuditLogs(await auditRes.json());
      if (annualRes.ok) setAnnualReports(await annualRes.json());
      if (nationalRes.ok) setNationalExamReports(await nationalRes.json());
    } catch (error) {
      console.error(error);
      setStatusMessage({ type: "error", message: language === "am" ? "ሪፖርቶችን መጫን አልተቻለም።" : "Failed to load reports." });
    } finally {
      setLoading(false);
      fetchReportsRef.current.isFetching = false;
    }
  }, [language]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  async function handleGenerateReport(reportType: string) {
    if (isGenerating) return;
    setIsGenerating(true);

    try {
      const res = await fetch(`${PRINCIPAL_API_BASE}/reports/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken('PRINCIPAL')}`,
        },
        body: JSON.stringify({ report_type: reportType }),
      });

      if (res.ok) {
        setStatusMessage({ type: "success", message: language === "am" ? "ሪፖርቱ በተሳካ ሁኔታ ተፈጥሯል።" : "Report generated successfully." });
        await fetchReports();
      } else {
        const errorData = await res.json();
        setStatusMessage({ type: "error", message: errorData.error || (language === "am" ? "ሪፖርት መፍጠር አልተቻለም።" : "Failed to generate report.") });
      }
    } catch (error) {
      setStatusMessage({ type: "error", message: language === "am" ? "ሪፖርት መፍጠር አልተቻለም።" : "Failed to generate report." });
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleExportAuditLogs() {
    try {
      const res = await fetch(`${PRINCIPAL_API_BASE}/reports/audit-logs`, {
        headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
      });

      if (res.ok) {
        const data: AuditLog[] = await res.json();
        const escapeCell = (val: unknown) => `"${String(val ?? "").replace(/"/g, '""')}"`;
        const csv = [
          `${t.action},${t.performedBy},${t.timestamp},${t.details}`,
          ...data.map((log) =>
            [
              escapeCell(log.action || "SYSTEM"),
              escapeCell(log.performed_by || "System"),
              escapeCell(log.timestamp ? new Date(log.timestamp).toLocaleString() : ""),
              escapeCell(typeof log.details === "object" ? JSON.stringify(log.details) : log.details || "No details"),
            ].join(",")
          ),
        ].join("\n");

        const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `audit-logs-${new Date().toISOString().split("T")[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        setStatusMessage({ type: "success", message: language === "am" ? "የኦዲት መዝገቦቹ ወደ ውጭ ተልከዋል።" : "Audit logs exported successfully." });
      } else {
        setStatusMessage({ type: "error", message: language === "am" ? "የኦዲት መዝገቦቹን ወደ ውጭ መላክ አልተቻለም።" : "Failed to export audit logs." });
      }
    } catch {
      setStatusMessage({ type: "error", message: language === "am" ? "የኦዲት መዝገቦቹን ወደ ውጭ መላክ አልተቻለም።" : "Failed to export audit logs." });
    }
  }

  async function handleDownloadFinanceReport() {
    try {
      const res = await fetch(`${PRINCIPAL_API_BASE}/financial/report`, {
        headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
      });
      if (!res.ok) {
        setStatusMessage({ type: "error", message: "Failed to fetch finance report." });
        return;
      }
      const report = await res.json();
      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const lines = [
        `Smart School Connect - Finance Report`,
        `Fiscal Year,${esc(report.fiscal_year)},Budget,${esc(report.budget_name)}`,
        `Total Budget,Allocated,Spent,Remaining,Total Income`,
        `${report.summary.total_budget},${report.summary.allocated_amount},${report.summary.spent_amount},${report.summary.remaining_amount},${report.summary.total_income}`,
        ``,
        `Category,Allocated,Spent,Remaining,Status,Note`,
        ...(report.allocations || []).map((a: any) =>
          [a.category, a.allocated_amount, a.spent_amount, a.remaining_amount, a.status, a.note || ""].map(esc).join(",")
        ),
        ``,
        `Expenditure ID,Category,Description,Amount,Date,Status`,
        ...(report.expenditures || []).map((ex: any) =>
          [ex.expenditure_id, ex.category, ex.description, ex.amount, new Date(ex.date).toLocaleDateString(), ex.status].map(esc).join(",")
        ),
      ];
      const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `finance_report_${report.fiscal_year || "school"}_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMessage({ type: "success", message: "Finance report downloaded successfully." });
    } catch {
      setStatusMessage({ type: "error", message: "Failed to download finance report." });
    }
  }

  async function handleGenerateAnnualReport(e: React.FormEvent) {
    e.preventDefault();
    const cleanYear = annualYearInput.trim();
    const sharedYearErr = validateField(cleanYear, [v.required("Academic year"), v.pattern(/^\d{4}(-\d{4})?$/, "Enter a valid academic year (e.g. 2025-2026).")]);
    if (sharedYearErr) {
      setAnnualYearError(sharedYearErr);
      return;
    }
    setAnnualYearError("");
    if (isGenerating) return;
    setIsGenerating(true);
    try {
      const res = await fetch(`${PRINCIPAL_API_BASE}/reports/annual`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken('PRINCIPAL')}`,
        },
        body: JSON.stringify({ academic_year: cleanYear }),
      });
      if (res.ok) {
        setStatusMessage({ type: "success", message: "Annual report generated successfully." });
        await fetchReports();
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusMessage({ type: "error", message: err.error || "Failed to generate annual report." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to generate annual report." });
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleSubmitToWoreda(reportId: number) {
    if (!confirm("Submit this annual school report to the Woreda Education Office?")) return;
    try {
      const res = await fetch(`${PRINCIPAL_API_BASE}/reports/annual/${reportId}/submit`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
      });
      if (res.ok) {
        setStatusMessage({ type: "success", message: "Annual report submitted to Woreda successfully." });
        await fetchReports();
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusMessage({ type: "error", message: err.error || "Failed to submit report to Woreda." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to submit report to Woreda." });
    }
  }

  function clearFilters() {
    setSearchQuery("");
    setYearFilter("");
    setStatusFilter("");
    setDateRange({ start: "", end: "" });
  }

  function getStatusLabel(status: string) {
    if (language === "en") return status;
    const labels: Record<string, string> = {
      PENDING: t.pending,
      SUBMITTED: t.submittedStatus,
      APPROVED: t.approved,
    };
    return labels[status] || status.replaceAll("_", " ");
  }

  function getReportTypeLabel(type: string) {
    if (language === "en") return type.replaceAll("_", " ");
    const labels: Record<string, string> = {
      ENROLLMENT: "ምዝገባ",
      PERFORMANCE: "አፈጻጸም",
      ATTENDANCE: "መገኘት",
      COMPLIANCE: "ተገዢነት",
    };
    return labels[type] || type.replaceAll("_", " ");
  }

  const filteredAcademicReports = academicReports.filter((report) => {
    const matchesSearch =
      searchQuery === "" ||
      report.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      report.description.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesYear = yearFilter === "" || report.academic_year === yearFilter;

    return matchesSearch && matchesYear;
  });

  const filteredComplianceReports = complianceReports.filter((report) => {
    const matchesSearch =
      searchQuery === "" ||
      report.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      report.description.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === "" || report.status === statusFilter;

    const matchesDateRange =
      dateRange.start === "" && dateRange.end === "" ||
      (dateRange.start && new Date(report.generated_date) >= new Date(dateRange.start)) &&
      (dateRange.end && new Date(report.generated_date) <= new Date(dateRange.end));

    return matchesSearch && matchesStatus && matchesDateRange;
  });

  const filteredAuditLogs = auditLogs.filter((log) => {
    const safeAction = String(log.action || "").toLowerCase();
    const safeBy = String(log.performed_by || "").toLowerCase();
    const safeDetails = String(log.details || "").toLowerCase();
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      searchQuery === "" || safeAction.includes(q) || safeBy.includes(q) || safeDetails.includes(q);

    const logTime = new Date(log.timestamp).getTime();
    const startOk = !dateRange.start || logTime >= new Date(dateRange.start).getTime();
    const endOk = !dateRange.end || logTime <= new Date(`${dateRange.end}T23:59:59`).getTime();

    return matchesSearch && startOk && endOk;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-slate-900 dark:text-white">{t.reports}</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{t.reportsSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleDownloadFinanceReport}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 self-start sm:self-auto"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
          Download Finance Report (CSV)
        </button>
      </div>

      {statusMessage && (
        <div className={`rounded-xl px-4 py-2.5 text-sm border ${
          statusMessage.type === "success" ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800" : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800"
        }`}>
          {statusMessage.message}
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 p-1 border border-slate-200 dark:border-slate-700">
        {[
          { key: "academic" as const, label: `${t.academicReportsTab} (${academicReports.length})` },
          { key: "compliance" as const, label: `${t.complianceReports} (${complianceReports.length})` },
          { key: "annual" as const, label: `Annual Reports (${annualReports.length})` },
          { key: "national" as const, label: `National Exams (${nationalExamReports.length})` },
          { key: "audit" as const, label: `${t.auditLogs} (${auditLogs.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              activeTab === tab.key
                ? "bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <input
          type="text"
          placeholder={t.search}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 w-64"
        />
        {activeTab === "academic" && (
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
          >
            <option value="">{t.allYears}</option>
            <option value="2024">2024</option>
            <option value="2025">2025</option>
            <option value="2026">2026</option>
          </select>
        )}
        {activeTab === "compliance" && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
          >
            <option value="">{t.allStatuses}</option>
            <option value="PENDING">{t.pending}</option>
            <option value="SUBMITTED">{t.submittedStatus}</option>
            <option value="APPROVED">{t.approved}</option>
          </select>
        )}
        {(activeTab === "compliance" || activeTab === "audit") && (
          <>
            <input
              type="date"
              value={dateRange.start}
              onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
            />
            <input
              type="date"
              value={dateRange.end}
              onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
            />
          </>
        )}
        {(searchQuery || yearFilter || statusFilter || dateRange.start || dateRange.end) && (
          <button
            onClick={clearFilters}
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
          >
            {t.clearFilters}
          </button>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400 shadow-sm border border-slate-200 dark:border-slate-700">
          {t.loadingPage}
        </div>
      ) : (
        <>
          {activeTab === "academic" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.academicReportsTab}</h2>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleGenerateReport("ENROLLMENT")}
                    disabled={isGenerating}
                    className="rounded-lg bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isGenerating ? t.generating : t.generateEnrollmentReport}
                  </button>
                  <button
                    onClick={() => handleGenerateReport("PERFORMANCE")}
                    disabled={isGenerating}
                    className="rounded-lg bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isGenerating ? t.generating : t.generatePerformanceReport}
                  </button>
                  <button
                    onClick={() => handleGenerateReport("ATTENDANCE")}
                    disabled={isGenerating}
                    className="rounded-lg bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isGenerating ? t.generating : t.generateAttendanceReport}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                {filteredAcademicReports.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    {academicReports.length === 0 ? t.noAcademicReports : t.noReportsMatch}
                  </div>
                ) : (
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700">
                      <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="px-6 py-3">{t.title}</th>
                        <th className="px-6 py-3">{t.type}</th>
                        <th className="px-6 py-3">{t.description}</th>
                        <th className="px-6 py-3">{t.academicYear}</th>
                        <th className="px-6 py-3">{t.generatedDate}</th>
                        <th className="px-6 py-3">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {filteredAcademicReports.map((report) => (
                        <tr key={report.report_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                          <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{report.title}</td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 px-2 py-0.5 text-xs font-medium">
                              {getReportTypeLabel(report.report_type)}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400 max-w-md truncate">{report.description}</td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{report.academic_year}</td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{new Date(report.generated_date).toLocaleDateString()}</td>
                          <td className="px-6 py-4">
                            <button 
                              onClick={() => { setSelectedReport(report); setShowReportModal(true); }}
                              className="text-sm text-orange-600 hover:text-orange-700 dark:hover:text-orange-400 font-medium"
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {activeTab === "compliance" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.complianceReports}</h2>
                <button
                  onClick={() => handleGenerateReport("COMPLIANCE")}
                  disabled={isGenerating}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isGenerating ? t.generating : t.generateComplianceReport}
                </button>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                {filteredComplianceReports.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    {complianceReports.length === 0 ? t.noComplianceReports : t.noReportsMatch}
                  </div>
                ) : (
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700">
                      <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="px-6 py-3">{t.title}</th>
                        <th className="px-6 py-3">{t.type}</th>
                        <th className="px-6 py-3">{t.description}</th>
                        <th className="px-6 py-3">{t.generatedDate}</th>
                        <th className="px-6 py-3">{t.status}</th>
                        <th className="px-6 py-3">{t.submittedDate}</th>
                        <th className="px-6 py-3">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {filteredComplianceReports.map((report) => (
                        <tr key={report.report_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                          <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{report.title}</td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 px-2 py-0.5 text-xs font-medium">
                              {getReportTypeLabel(report.report_type)}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400 max-w-md truncate">{report.description}</td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{new Date(report.generated_date).toLocaleDateString()}</td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                              report.status === "SUBMITTED" ? "bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300" :
                              report.status === "PENDING" ? "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300" :
                              report.status === "APPROVED" ? "bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300" :
                              "bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                            }`}>
                              {getStatusLabel(report.status)}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                            {report.submitted_date ? new Date(report.submitted_date).toLocaleDateString() : t.notAvailable}
                          </td>
                          <td className="px-6 py-4">
                            <button 
                              onClick={() => { setSelectedReport(report); setShowReportModal(true); }}
                              className="text-sm text-orange-600 hover:text-orange-700 dark:hover:text-orange-400 font-medium"
                            >
                              {t.view}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {activeTab === "annual" && (
            <div className="space-y-6">
              <form onSubmit={handleGenerateAnnualReport} noValidate className="flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-white dark:bg-slate-800 p-5 shadow-sm border border-slate-200 dark:border-slate-700">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">Annual School Reports (Woreda)</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Compile annual enrollment, staffing, and budget reports and submit to Woreda</p>
                </div>
                <div className="flex items-start gap-2">
                  <div>
                    <input
                      type="text"
                      value={annualYearInput}
                      onChange={(e) => {
                        setAnnualYearInput(e.target.value);
                        if (annualYearError) setAnnualYearError("");
                      }}
                      onBlur={() => {
                        const msg = validateField(annualYearInput, [v.required("Academic year"), v.pattern(/^\d{4}(-\d{4})?$/, "Enter a valid academic year (e.g. 2025-2026).")]);
                        if (msg) setAnnualYearError(msg);
                      }}
                      placeholder="e.g. 2025-2026"
                      className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm w-36"
                    />
                    {annualYearError && <p className="mt-1 text-xs text-rose-600">{annualYearError}</p>}
                  </div>
                  <button
                    type="submit"
                    disabled={isGenerating}
                    className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                  >
                    {isGenerating ? t.generating : "Generate Annual Report"}
                  </button>
                </div>
              </form>

              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                {annualReports.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">No annual reports generated yet.</div>
                ) : (
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700">
                      <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="px-6 py-3">Academic Year</th>
                        <th className="px-6 py-3">Enrollment</th>
                        <th className="px-6 py-3">Teachers</th>
                        <th className="px-6 py-3">Generated</th>
                        <th className="px-6 py-3">Woreda Status</th>
                        <th className="px-6 py-3">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {annualReports.map((rep) => (
                        <tr key={rep.report_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                          <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{rep.academic_year}</td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{rep.report_data?.enrollment ?? 0}</td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{rep.report_data?.staff_count ?? 0}</td>
                          <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{new Date(rep.created_at).toLocaleDateString()}</td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                              rep.submitted_to_woreda
                                ? "bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300"
                                : "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
                            }`}>
                              {rep.submitted_to_woreda ? "Submitted to Woreda" : "Draft"}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            {!rep.submitted_to_woreda && (
                              <button
                                onClick={() => handleSubmitToWoreda(rep.report_id)}
                                className="text-xs font-medium text-orange-600 hover:text-orange-700"
                              >
                                Submit to Woreda
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {activeTab === "national" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="p-6 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">National Exam Performance Reports</h2>
              </div>
              {nationalExamReports.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">No national exam reports recorded.</div>
              ) : (
                <table className="min-w-full">
                  <thead className="bg-slate-50 dark:bg-slate-700">
                    <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="px-6 py-3">Exam</th>
                      <th className="px-6 py-3">Academic Year</th>
                      <th className="px-6 py-3">Grade</th>
                      <th className="px-6 py-3">Candidates</th>
                      <th className="px-6 py-3">Passed</th>
                      <th className="px-6 py-3">Pass Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {nationalExamReports.map((exam) => (
                      <tr key={exam.exam_report_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                        <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{exam.exam_name}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{exam.academic_year}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">Grade {exam.grade_level}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{exam.total_candidates}</td>
                        <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{exam.passed_count}</td>
                        <td className="px-6 py-4 text-sm font-semibold text-orange-600">{exam.pass_rate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === "audit" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-slate-900 dark:text-white">{t.auditLogs}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Real-time system &amp; principal accountability trail ({filteredAuditLogs.length} entries)</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fetchReports()}
                    className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAuditLogs}
                    className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    {t.exportCsv}
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
                {filteredAuditLogs.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    {auditLogs.length === 0 ? t.noAuditLogs : t.noLogsMatch}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700/70">
                      <tr className="text-left">
                        <th className="px-5">{t.action}</th>
                        <th className="px-5">{t.performedBy}</th>
                        <th className="px-5">{t.timestamp}</th>
                        <th className="px-5">{t.details}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {filteredAuditLogs.map((log) => (
                        <tr key={log.log_id}>
                          <td className="px-5">
                            <span className="inline-flex items-center rounded-full border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 px-2.5 py-0.5 text-[11px] font-semibold">
                              {log.action}
                            </span>
                          </td>
                          <td className="px-5 text-sm font-medium text-slate-800 dark:text-slate-200">{log.performed_by || "System"}</td>
                          <td className="px-5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">{new Date(log.timestamp).toLocaleString()}</td>
                          <td className="px-5 text-xs text-slate-600 dark:text-slate-300 max-w-md">{log.details || "Recorded action"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Report View Modal */}
      {showReportModal && selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 px-6 py-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{selectedReport.title}</h2>
              <button
                onClick={() => setShowReportModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{t.reportType}</p>
                    <p className="text-lg font-semibold text-slate-900 dark:text-white">{getReportTypeLabel(selectedReport.report_type)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{t.academicYear}</p>
                    <p className="text-lg font-semibold text-slate-900 dark:text-white">{selectedReport.academic_year}</p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{t.generatedDate}</p>
                    <p className="text-lg font-semibold text-slate-900 dark:text-white">{new Date(selectedReport.generated_date).toLocaleString()}</p>
                  </div>
                </div>

                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">{t.description}</p>
                  <p className="text-slate-900 dark:text-white">{selectedReport.description}</p>
                </div>

                {/* Report Data Display */}
                {selectedReport.data && (
                  <div className="bg-slate-50 dark:bg-slate-700 rounded-xl p-6">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{t.reportData}</h3>
                    
                    {selectedReport.data.type === 'ENROLLMENT' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-4">
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">{selectedReport.data.total_students || 0}</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{t.totalStudents}</p>
                          </div>
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">{Object.keys(selectedReport.data.enrollment_by_grade || {}).length}</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{t.gradeLevels}</p>
                          </div>
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">{selectedReport.data.attendance_rate ?? t.notAvailable}%</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{t.attendanceRate}</p>
                          </div>
                        </div>

                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-white mb-2">{t.enrollmentByGrade}</h4>
                          <div className="grid grid-cols-4 gap-2">
                            {Object.entries(selectedReport.data.enrollment_by_grade || {}).map(([grade, count]) => (
                              <div key={grade} className="bg-white dark:bg-slate-800 rounded-lg p-3 text-center">
                                <p className="text-xl font-bold text-slate-900 dark:text-white">{String(count)}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">{t.grade} {grade}</p>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-white mb-2">{t.enrollmentByGender}</h4>
                          <div className="grid grid-cols-3 gap-2">
                            <div className="bg-blue-50 dark:bg-blue-900/30 rounded-lg p-3 text-center">
                              <p className="text-xl font-bold text-blue-700 dark:text-blue-300">{selectedReport.data.enrollment_by_gender?.male || 0}</p>
                              <p className="text-xs text-blue-600 dark:text-blue-400">{t.male}</p>
                            </div>
                            <div className="bg-pink-50 dark:bg-pink-900/30 rounded-lg p-3 text-center">
                              <p className="text-xl font-bold text-pink-700 dark:text-pink-300">{selectedReport.data.enrollment_by_gender?.female || 0}</p>
                              <p className="text-xs text-pink-600 dark:text-pink-400">{t.female}</p>
                            </div>
                            <div className="bg-purple-50 dark:bg-purple-900/30 rounded-lg p-3 text-center">
                              <p className="text-xl font-bold text-purple-700 dark:text-purple-300">{selectedReport.data.enrollment_by_gender?.other || 0}</p>
                              <p className="text-xs text-purple-600 dark:text-purple-400">{t.other}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedReport.data.type === 'PERFORMANCE' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-4">
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">{selectedReport.data.total_grades || 0}</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{t.totalGrades}</p>
                          </div>
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">{Object.keys(selectedReport.data.performance_by_grade || {}).length}</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{t.gradeLevels}</p>
                          </div>
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">{selectedReport.data.average_score ?? t.notAvailable}</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{t.averageScore}</p>
                          </div>
                        </div>

                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-white mb-2">{t.performanceByGrade}</h4>
                          <div className="grid grid-cols-4 gap-2">
                            {Object.entries(selectedReport.data.performance_by_grade || {}).map(([grade, data]) => {
                              const gradeStats = data as { average?: number | string } | null;
                              return (
                                <div key={grade} className="bg-white dark:bg-slate-800 rounded-lg p-3 text-center">
                                  <p className="text-xl font-bold text-slate-900 dark:text-white">{gradeStats?.average ?? 0}</p>
                                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.grade} {grade}</p>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-white mb-2">{t.gradeDistribution}</h4>
                          <div className="grid grid-cols-5 gap-2">
                            {Object.entries(selectedReport.data.grade_distribution || {}).map(([grade, count]) => (
                              <div key={grade} className="bg-white dark:bg-slate-800 rounded-lg p-3 text-center">
                                <p className="text-xl font-bold text-slate-900 dark:text-white">{String(count)}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">{t.grade} {grade}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedReport.data.type === 'ATTENDANCE' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-4 gap-4">
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">{selectedReport.data.total_records || 0}</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{t.totalRecords}</p>
                          </div>
                          <div className="bg-orange-50 dark:bg-orange-900/30 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">{selectedReport.data.present_count || 0}</p>
                            <p className="text-sm text-orange-600 dark:text-orange-400">{t.present}</p>
                          </div>
                          <div className="bg-rose-50 dark:bg-rose-900/30 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-rose-600 dark:text-rose-400">{selectedReport.data.absent_count || 0}</p>
                            <p className="text-sm text-rose-600 dark:text-rose-400">{t.absent}</p>
                          </div>
                          <div className="bg-amber-50 dark:bg-amber-900/30 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">{selectedReport.data.late_count || 0}</p>
                            <p className="text-sm text-amber-600 dark:text-amber-400">{t.late}</p>
                          </div>
                        </div>

                        <div className="bg-white dark:bg-slate-800 rounded-lg p-6 text-center">
                          <p className="text-5xl font-bold text-orange-600 dark:text-orange-400">{selectedReport.data.attendance_rate || 0}%</p>
                          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">{t.overallAttendanceRate}</p>
                        </div>
                      </div>
                    )}

                    {selectedReport.report_type === 'COMPLIANCE' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">{getStatusLabel(selectedReport.status)}</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{t.status}</p>
                          </div>
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-3xl font-bold text-slate-900 dark:text-white">{selectedReport.academic_year}</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{t.academicYear}</p>
                          </div>
                        </div>

                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-white mb-2">{t.complianceType}</h4>
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-3">
                            <p className="text-slate-900 dark:text-white">{selectedReport.compliance_type || 'GENERAL'}</p>
                          </div>
                        </div>

                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-white mb-2">{t.actionRequired}</h4>
                          <div className="bg-white dark:bg-slate-800 rounded-lg p-3">
                            <p className={`font-medium ${selectedReport.action_required ? 'text-rose-600 dark:text-rose-400' : 'text-orange-600 dark:text-orange-400'}`}>
                              {selectedReport.action_required ? t.yes : t.no}
                            </p>
                          </div>
                        </div>

                        {selectedReport.submitted_date && (
                          <div>
                            <h4 className="font-semibold text-slate-900 dark:text-white mb-2">{t.submittedDate}</h4>
                            <div className="bg-white dark:bg-slate-800 rounded-lg p-3">
                              <p className="text-slate-900 dark:text-white">{new Date(selectedReport.submitted_date).toLocaleString()}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
