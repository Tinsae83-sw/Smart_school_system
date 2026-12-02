"use client";

import React, { useEffect, useState } from "react";
import { DEPARTMENT_HEAD_API_BASE as API_BASE } from "@/lib/api";
import { toast } from "@/components/Toast";

type ReportOverview = {
  department: string;
  available_reports: {
    name: string;
    endpoint: string;
    description: string;
    formats: string[];
  }[];
  statistics: {
    total_teachers: number;
    total_grades: number;
    total_attendance_records: number;
    total_lesson_plans: number;
  };
};

type QuickReport = {
  title: string;
  subtitle?: string;
  summary: { label: string; value: string | number }[];
  columns: string[];
  rows: Record<string, any>[];
};

const QUICK_REPORTS = [
  { key: "grade-distribution", label: "Grade Distribution Analysis", icon: "chart" },
  { key: "teacher-workload", label: "Teacher Workload Report", icon: "users" },
  { key: "lesson-plan-compliance", label: "Lesson Plan Compliance", icon: "book" },
  { key: "resource-utilization", label: "Resource Utilization", icon: "box" },
  { key: "intervention-progress", label: "Intervention Progress Report", icon: "check" },
] as const;

function iconFor(kind: string) {
  const paths: Record<string, string> = {
    chart: "M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z M13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z",
    users: "M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342M6.75 15a.75.75 0 100-1.5.75.75 0 000 1.5zm0 0v-3.675A55.378 55.378 0 0112 8.443m-7.007 11.55A5.981 5.981 0 006.75 15.75v-1.5",
    book: "M12 6.642A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25",
    box: "M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25m-17.25 0a2.25 2.25 0 012.25-2.25h12.75a2.25 2.25 0 012.25 2.25m-2.25 0h.008v.008h-.008V7.5z",
    check: "M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  };
  return paths[kind] || paths.chart;
}

function formatCell(value: any): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(1);
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return new Date(value).toLocaleDateString();
  }
  return String(value);
}

function humanize(key: string): string {
  return key.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}

function QuickReportView({ report }: { report: QuickReport }) {
  return (
    <div className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
      <div className="border-b border-slate-200 px-6 py-4">
        <h2 className="text-lg font-bold text-slate-900">{report.title}</h2>
        {report.subtitle && <p className="text-sm text-slate-500 mt-0.5">{report.subtitle}</p>}
      </div>
      {report.summary.length > 0 && (
        <div className="grid gap-3 px-6 py-4 sm:grid-cols-2 lg:grid-cols-4">
          {report.summary.map((s, i) => (
            <div key={i} className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">{s.label}</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{s.value}</p>
            </div>
          ))}
        </div>
      )}
      {report.rows.length > 0 ? (
        <div className="overflow-x-auto px-6 pb-6">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                {report.columns.map(col => (
                  <th key={col} className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-slate-500">
                    {humanize(col)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row, i) => (
                <tr key={i} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                  {report.columns.map(col => (
                    <td key={col} className="px-3 py-2.5 text-slate-700">{formatCell(row[col])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-6 pb-6 text-sm text-slate-500">No data available for this report.</p>
      )}
    </div>
  );
}

function DepartmentReportView({ data }: { data: any }) {
  const summary = data.summary || {};
  const summaryLabels: Record<string, string> = {
    total_teachers: "Teachers",
    total_classes: "Classes",
    total_students: "Students",
    graded_items: "Graded Items",
    attendance_records: "Attendance Records",
    average_score_pct: "Avg Score %",
    attendance_rate_pct: "Attendance Rate %"
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-bold text-slate-900 capitalize">{String(data.report_type || "academic")} Report</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {data.department} · Generated {new Date(data.generated_at).toLocaleString()}
            {` · Term: ${data.filters?.term === "all" ? "All" : data.filters?.term} · Grade: ${data.filters?.grade_level === "all" ? "All" : `Grade ${data.filters?.grade_level}`}`}
          </p>
        </div>
        <div className="grid gap-3 px-6 py-4 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(summary).map(([key, value]) => (
            <div key={key} className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">{summaryLabels[key] || humanize(key)}</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{formatCell(value)}</p>
            </div>
          ))}
        </div>
      </div>

      {data.grade_distribution && (
        <QuickReportView
          report={{
            title: "Grade Distribution",
            subtitle: "Letter grade breakdown across graded work",
            summary: Object.entries(data.grade_distribution).map(([g, c]: any) => ({ label: `Grade ${g}`, value: c })),
            columns: ["grade", "count"],
            rows: Object.entries(data.grade_distribution).map(([g, c]: any) => ({ grade: g, count: c }))
          }}
        />
      )}

      {data.subject_performance && (
        <QuickReportView
          report={{
            title: "Subject Performance",
            subtitle: "Average percentage by subject",
            summary: [],
            columns: ["subject", "teachers", "classes", "graded_items", "average_pct"],
            rows: data.subject_performance
          }}
        />
      )}

      {data.subjects && (
        <QuickReportView
          report={{
            title: "Subject-wise Report",
            subtitle: "Performance metrics by subject",
            summary: [],
            columns: ["subject", "teachers", "classes", "graded_items", "average_pct"],
            rows: data.subjects
          }}
        />
      )}

      {data.teachers && (
        <QuickReportView
          report={{
            title: "Teacher Performance",
            subtitle: "Workload, classes and average scores per teacher",
            summary: [
              { label: "Teachers", value: data.teachers.length },
              { label: "With Scores", value: data.teachers.filter((t: any) => t.average_score_pct !== null).length }
            ],
            columns: ["name", "subjects", "classes", "average_score_pct"],
            rows: data.teachers.map((t: any) => ({
              name: t.name,
              subjects: t.subjects,
              classes: t.classes,
              lesson_plans: `${t.lesson_plans.approved}/${t.lesson_plans.total} approved`,
              average_score_pct: t.average_score_pct
            }))
          }}
        />
      )}

      {data.attendance && (
        <>
          <QuickReportView
            report={{
              title: "Attendance Overview",
              subtitle: "Overall attendance statistics",
              summary: [
                { label: "Records", value: data.attendance.total_records },
                { label: "Present", value: data.attendance.present },
                { label: "Absent", value: data.attendance.absent },
                { label: "Late", value: data.attendance.late },
                { label: "Attendance Rate", value: `${data.attendance.attendance_rate_pct}%` }
              ],
              columns: [],
              rows: []
            }}
          />
          <QuickReportView
            report={{
              title: "Attendance by Class",
              subtitle: "Present rate per class",
              summary: [],
              columns: ["class_name", "total_records", "present", "rate_pct"],
              rows: data.attendance.by_class
            }}
          />
        </>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const [loading, setLoading] = useState(false);
  const [quickLoading, setQuickLoading] = useState<string | null>(null);
  const [reportData, setReportData] = useState<any>(null);
  const [quickReport, setQuickReport] = useState<QuickReport | null>(null);
  const [overview, setOverview] = useState<ReportOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [filters, setFilters] = useState({ type: "academic", term: "current", grade_level: "all" });

  function authHeaders(): HeadersInit {
    const token = localStorage.getItem("dept_head_token");
    return { Authorization: `Bearer ${token}` };
  }

  async function generateReport(format: string = "json") {
    setLoading(true);
    setQuickReport(null);
    try {
      const params = new URLSearchParams({ format, type: filters.type });
      if (filters.term !== "current") params.set("term", filters.term);
      if (filters.grade_level !== "all") params.set("grade_level", filters.grade_level);

      const res = await fetch(`${API_BASE}/reports/generate?${params}`, {
        headers: authHeaders()
      });
      if (res.ok) {
        if (format === "csv") {
          const blob = await res.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `department_${filters.type}_report_${Date.now()}.csv`;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
          toast.success("Report exported");
        } else {
          setReportData(await res.json());
        }
      } else {
        toast.error("Failed to generate report");
      }
    } catch (error) {
      console.error("Error generating report:", error);
      toast.error("Failed to generate report");
    } finally {
      setLoading(false);
    }
  }

  async function runQuickReport(key: string) {
    setQuickLoading(key);
    setReportData(null);
    try {
      const endpoints: Record<string, string> = {
        "grade-distribution": "/academics/grade-distribution",
        "teacher-workload": "/teachers",
        "lesson-plan-compliance": "/lesson-plans",
        "resource-utilization": "/resources",
        "intervention-progress": "/interventions"
      };
      const res = await fetch(`${API_BASE}${endpoints[key]}`, { headers: authHeaders() });
      if (!res.ok) throw new Error("Request failed");
      const data = await res.json();
      setQuickReport(buildQuickReport(key, data));
    } catch (error) {
      console.error("Quick report error:", error);
      toast.error("Failed to load report");
    } finally {
      setQuickLoading(null);
    }
  }

  function buildQuickReport(key: string, data: any): QuickReport {
    switch (key) {
      case "grade-distribution": {
        const rows = ["A", "B", "C", "D", "F"].map(g => ({
          grade: g,
          count: data.distribution?.[g] ?? 0,
          percent: `${data.percentages?.[g] ?? 0}%`
        }));
        return {
          title: "Grade Distribution Analysis",
          subtitle: `${data.total ?? 0} graded items`,
          summary: [
            { label: "Total Graded", value: data.total ?? 0 },
            { label: "Highest", value: "A" },
            { label: "Pass Rate (A–C)", value: `${((data.distribution?.A ?? 0) + (data.distribution?.B ?? 0) + (data.distribution?.C ?? 0))} grades` }
          ],
          columns: ["grade", "count", "percent"],
          rows
        };
      }
      case "teacher-workload": {
        const teachers = data.teachers || [];
        return {
          title: "Teacher Workload Report",
          subtitle: `${teachers.length} teachers in department`,
          summary: [
            { label: "Teachers", value: teachers.length },
            { label: "Total Workload", value: teachers.reduce((s: number, t: any) => s + (t.workload || 0), 0) },
            { label: "Active", value: teachers.filter((t: any) => t.status === "Active").length }
          ],
          columns: ["full_name", "department", "subjects", "workload", "status"],
          rows: teachers.map((t: any) => ({
            full_name: t.full_name,
            department: t.department,
            subjects: Array.isArray(t.subjects) ? t.subjects.join(", ") : t.subjects,
            workload: t.workload ?? t.classes?.length ?? 0,
            status: t.status
          }))
        };
      }
      case "lesson-plan-compliance": {
        const plans = Array.isArray(data) ? data : [];
        const count = (s: string) => plans.filter(p => p.status === s).length;
        return {
          title: "Lesson Plan Compliance",
          subtitle: `${plans.length} lesson plans submitted`,
          summary: [
            { label: "Total", value: plans.length },
            { label: "Approved", value: count("APPROVED") },
            { label: "Pending", value: count("PENDING") },
            { label: "Rejected", value: count("REJECTED") }
          ],
          columns: ["teacher_name", "subject", "class", "status", "submitted_date"],
          rows: plans.slice(0, 50).map((p: any) => ({
            teacher_name: p.teacher_name,
            subject: p.subject,
            class: p.class,
            status: p.status,
            submitted_date: p.submitted_date
          }))
        };
      }
      case "resource-utilization": {
        const resources = Array.isArray(data) ? data : [];
        const inUse = resources.filter((r: any) => r.status === "IN_USE").length;
        const available = resources.filter((r: any) => r.status === "AVAILABLE").length;
        return {
          title: "Resource Utilization",
          subtitle: `${resources.length} resources in department`,
          summary: [
            { label: "Total", value: resources.length },
            { label: "Available", value: available },
            { label: "In Use", value: inUse },
            { label: "Allocated Units", value: resources.reduce((s: number, r: any) => s + (r.allocated || 0), 0) }
          ],
          columns: ["name", "type", "quantity", "allocated", "status"],
          rows: resources.map((r: any) => ({
            name: r.name,
            type: r.type,
            quantity: r.quantity,
            allocated: r.allocated,
            status: r.status
          }))
        };
      }
      case "intervention-progress": {
        const items = Array.isArray(data) ? data : [];
        const count = (s: string) => items.filter(i => i.status === s).length;
        return {
          title: "Intervention Progress Report",
          subtitle: `${items.length} intervention plans`,
          summary: [
            { label: "Total", value: items.length },
            { label: "Active", value: count("ACTIVE") },
            { label: "Completed", value: count("COMPLETED") },
            { label: "Cancelled", value: count("CANCELLED") }
          ],
          columns: ["student", "type", "status", "start_date", "end_date"],
          rows: items.map((i: any) => ({
            student: i.student?.user?.full_name || i.student?.full_name || "—",
            type: i.type,
            status: i.status,
            start_date: i.start_date,
            end_date: i.end_date
          }))
        };
      }
      default:
        return { title: "Report", summary: [], columns: [], rows: [] };
    }
  }

  async function fetchOverview() {
    setOverviewLoading(true);
    try {
      const res = await fetch(`${API_BASE}/reports`, { headers: authHeaders() });
      if (res.ok) {
        setOverview(await res.json());
      }
    } catch (error) {
      console.error("Error fetching overview:", error);
    } finally {
      setOverviewLoading(false);
    }
  }

  useEffect(() => {
    fetchOverview();
  }, []);

  const stats = overview?.statistics;
  const statCards = stats ? [
    { label: "Total Teachers", value: stats.total_teachers, icon: "M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z", color: "bg-orange-50 text-orange-600" },
    { label: "Total Grades", value: stats.total_grades, icon: "M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25", color: "bg-emerald-50 text-emerald-600" },
    { label: "Attendance Records", value: stats.total_attendance_records, icon: "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5", color: "bg-sky-50 text-sky-600" },
    { label: "Lesson Plans", value: stats.total_lesson_plans, icon: "M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z", color: "bg-purple-50 text-purple-600" },
  ] : [];

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Department Reports</h1>
        <p className="mt-1 text-sm text-slate-500">
          {overview ? `Reports for ${overview.department}` : "Generate and export department performance reports"}
        </p>
      </div>

      {/* Statistics Overview */}
      {overviewLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-600 border-t-transparent" />
        </div>
      ) : statCards.length > 0 && (
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statCards.map((card, i) => (
            <div key={i} className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <div className="flex items-center gap-3">
                <div className={`rounded-xl p-3 ${card.color}`}>
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d={card.icon} />
                  </svg>
                </div>
                <div>
                  <p className="text-sm text-slate-500">{card.label}</p>
                  <p className="text-2xl font-bold text-slate-900">{card.value}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-900">Generate Report</h2>
          <p className="mt-1 text-sm text-slate-500">Create a comprehensive department report</p>

          <div className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Report Type</label>
              <select
                value={filters.type}
                onChange={(e) => setFilters(prev => ({ ...prev, type: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
              >
                <option value="academic">Academic Performance Report</option>
                <option value="teacher">Teacher Performance Report</option>
                <option value="subject">Subject-wise Report</option>
                <option value="attendance">Attendance Report</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Term</label>
              <select
                value={filters.term}
                onChange={(e) => setFilters(prev => ({ ...prev, term: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
              >
                <option value="current">Current Term</option>
                <option value="SEMESTER_1">Semester 1</option>
                <option value="SEMESTER_2">Semester 2</option>
                <option value="ANNUAL">Annual</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Grade Level</label>
              <select
                value={filters.grade_level}
                onChange={(e) => setFilters(prev => ({ ...prev, grade_level: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
              >
                <option value="all">All Grades</option>
                <option value="9">Grade 9</option>
                <option value="10">Grade 10</option>
                <option value="11">Grade 11</option>
                <option value="12">Grade 12</option>
              </select>
            </div>

            <div className="flex gap-3 pt-4">
              <button
                onClick={() => generateReport("json")}
                disabled={loading}
                className="flex-1 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading && <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>}
                {loading ? "Generating..." : "View Report"}
              </button>
              <button
                onClick={() => generateReport("csv")}
                disabled={loading}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition disabled:opacity-50"
              >
                Export CSV
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-900">Quick Reports</h2>
          <p className="mt-1 text-sm text-slate-500">Access pre-configured reports</p>

          <div className="mt-6 space-y-3">
            {QUICK_REPORTS.map((report) => (
              <button
                key={report.key}
                onClick={() => runQuickReport(report.key)}
                disabled={quickLoading !== null}
                className="w-full flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition disabled:opacity-50"
              >
                <span className="flex items-center gap-3">
                  {quickLoading === report.key ? (
                    <svg className="w-5 h-5 animate-spin text-orange-600" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
                  ) : (
                    <svg className="w-5 h-5 text-orange-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d={iconFor(report.icon)} />
                    </svg>
                  )}
                  {report.label}
                </span>
                <svg className="w-5 h-5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="mt-6">
        {quickReport && <QuickReportView report={quickReport} />}
        {reportData && !quickReport && <DepartmentReportView data={reportData} />}
        {!reportData && !quickReport && (
          <div className="rounded-2xl bg-white p-12 text-center shadow-sm border border-slate-200">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100">
              <svg className="w-7 h-7 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>
            </div>
            <p className="font-medium text-slate-700">No report generated yet</p>
            <p className="mt-1 text-sm text-slate-500">Pick a report type above or run a quick report to see results here.</p>
          </div>
        )}
      </div>
    </div>
  );
}
