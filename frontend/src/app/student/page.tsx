"use client";

import { useEffect, useState } from "react";
import { useStudent } from "./StudentContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { studentTranslations } from "@/translations/student";
import { CHART_PALETTE, PortalBarChart, PortalDonutChart } from "@/components/charts/PortalCharts";
import { 
  BookOpen, 
  BarChart3, 
  Calendar, 
  Bell, 
  FileText, 
  TrendingUp, 
  GraduationCap,
  MessageSquare,
  Play,
  Library,
  Clock,
  CheckCircle,
  XCircle,
  Users
} from "lucide-react";

export default function StudentDashboard() {
  const { profile, authFetch } = useStudent();
  const { language } = useLanguage();
  const t = studentTranslations[language === "am" ? "am" : "en"];
  const d = t.dashboard;
  const [dashboard, setDashboard] = useState<any>(null);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  useEffect(() => {
    loadDashboard();
    loadAnnouncements();
    loadNotifications();
  }, []);

  async function loadDashboard() {
    try {
      const data = await authFetch("/api/student/dashboard");
      setDashboard(data);
    } catch (error) {
      console.error("Failed to load dashboard:", error);
      setDashboard(null);
    }
  }

  async function loadAnnouncements() {
    try {
      const data = await authFetch("/api/student/announcements");
      setAnnouncements(data);
    } catch (error) {
      console.error("Failed to load announcements:", error);
      setAnnouncements([]);
    }
  }

  async function loadNotifications() {
    try {
      const data = await authFetch("/api/student/notifications");
      setNotifications(data);
    } catch (error) {
      console.error("Failed to load notifications:", error);
      setNotifications([]);
    }
  }

  const unreadCount = notifications.filter((n) => !n.read).length;
  const upcomingAssignments = dashboard?.upcoming_assignments || [];
  const recentGrades = dashboard?.recent_grades || [];
  const attendanceSummary = dashboard?.attendance_summary || { present: 0, total: 0, percentage: 0 };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return d.greetingMorning;
    if (hour < 18) return d.greetingAfternoon;
    return d.greetingEvening;
  };

  return (
    <div className="space-y-8">
      {/* Page Header with Gradient */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-8 shadow-none dark:border-slate-700 dark:bg-slate-800">
        <div className="absolute top-0 right-0 -mt-4 -mr-4 w-32 h-32 bg-teal-100/70 rounded-full blur-2xl dark:bg-teal-900/20"></div>
        <div className="absolute bottom-0 left-0 -mb-4 -ml-4 w-24 h-24 bg-amber-100/70 rounded-full blur-2xl dark:bg-amber-900/20"></div>
        <div className="relative z-10">
          <h1 className="text-3xl font-bold mb-2 text-slate-900 dark:text-white">{getGreeting()}, {profile?.full_name?.split(' ')[0] || t.common.student}!</h1>
          <p className="text-slate-500 dark:text-slate-400 text-lg">{d.subtitle}</p>
        </div>
      </div>

      {/* Modern Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="group bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-lg border border-slate-100 dark:border-slate-700 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <div className="flex items-center justify-between mb-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-400 to-teal-600 flex items-center justify-center shadow-lg shadow-teal-200 dark:shadow-teal-900/50">
              <BookOpen className="w-7 h-7 text-white" />
            </div>
            <span className="text-xs font-semibold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/30 px-3 py-1 rounded-full">{d.assignments}</span>
          </div>
          <p className="text-4xl font-bold text-slate-900 dark:text-white mb-1">{upcomingAssignments.length}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">{d.upcomingDeadlines}</p>
        </div>

        <div className="group bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-lg border border-slate-100 dark:border-slate-700 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <div className="flex items-center justify-between mb-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-400 to-teal-500 flex items-center justify-center shadow-lg shadow-teal-200 dark:shadow-teal-900/50">
              <BarChart3 className="w-7 h-7 text-white" />
            </div>
            <span className="text-xs font-semibold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/30 px-3 py-1 rounded-full">{d.grades}</span>
          </div>
          <p className="text-4xl font-bold text-slate-900 dark:text-white mb-1">{recentGrades.filter((g: any) => g.score != null).length}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">{d.recentlyGraded}</p>
        </div>

        <div className="group bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-lg border border-slate-100 dark:border-slate-700 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <div className="flex items-center justify-between mb-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-400 to-teal-600 flex items-center justify-center shadow-lg shadow-teal-200 dark:shadow-teal-900/50">
              <Calendar className="w-7 h-7 text-white" />
            </div>
            <span className="text-xs font-semibold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/30 px-3 py-1 rounded-full">{d.attendance}</span>
          </div>
          <p className="text-4xl font-bold text-slate-900 dark:text-white mb-1">{attendanceSummary.percentage}%</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">{d.attendanceRate}</p>
        </div>

        <div className="group bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-lg border border-slate-100 dark:border-slate-700 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <div className="flex items-center justify-between mb-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-400 to-teal-500 flex items-center justify-center shadow-lg shadow-teal-200 dark:shadow-teal-900/50">
              <Bell className="w-7 h-7 text-white" />
            </div>
            <span className="text-xs font-semibold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/30 px-3 py-1 rounded-full">{d.alerts}</span>
          </div>
          <p className="text-4xl font-bold text-slate-900 dark:text-white mb-1">{unreadCount}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">{d.unreadNotifications}</p>
        </div>
      </div>

      {/* Data Visualizations */}
      <div className="grid gap-6 lg:grid-cols-2">
        <PortalBarChart
          title={d.recentGradesTitle}
          subtitle={d.recentlyGraded}
          data={recentGrades
            .filter((g: any) => g.score != null)
            .slice(0, 6)
            .map((g: any) => ({
              name: (g.subject || g.assignment_title || t.common.subject).slice(0, 14),
              score: Number(g.score) || 0,
            }))}
          xKey="name"
          series={[{ key: "score", label: t.common.points, color: CHART_PALETTE.teal }]}
          emptyMessage={d.noGradedSubmissions}
        />
        <PortalDonutChart
          title={d.attendanceSummaryTitle}
          subtitle={d.overallAttendance}
          data={[
            { name: t.common.present, value: Number(attendanceSummary.present || 0), color: CHART_PALETTE.teal },
            { name: t.common.absent, value: Math.max(0, Number(attendanceSummary.total || 0) - Number(attendanceSummary.present || 0)), color: CHART_PALETTE.gold },
          ]}
          centerLabel={t.common.total}
          emptyMessage={d.overallAttendance}
        />
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Upcoming Assignment Deadlines */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg border border-slate-100 dark:border-slate-700 overflow-hidden">
          <div className="bg-white dark:bg-slate-800 px-6 py-4 border-b border-teal-100 dark:border-teal-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              {d.upcomingDeadlinesTitle}
            </h2>
          </div>
          <div className="p-6">
            {upcomingAssignments.length > 0 ? (
              <div className="space-y-4">
                {upcomingAssignments.slice(0, 5).map((assignment: any, index: number) => (
                  <div key={assignment.assignment_id} className="group rounded-xl bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-700 dark:to-slate-600 border border-slate-200 dark:border-slate-600 p-4 hover:shadow-md transition-all duration-300">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-semibold text-teal-600 dark:text-teal-400 bg-teal-100 dark:bg-teal-900/30 px-2 py-0.5 rounded-full">
                            {index + 1}
                          </span>
                          <p className="font-semibold text-slate-900 dark:text-white">{assignment.title}</p>
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{assignment.subject || t.common.subject}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-bold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/30 px-3 py-1.5 rounded-lg block">
                          {new Date(assignment.due_date).toLocaleDateString()}
                        </span>
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{assignment.max_score} {t.common.points}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <BookOpen className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                <p className="text-slate-500 dark:text-slate-400">{d.noUpcomingDeadlines}</p>
              </div>
            )}
          </div>
        </div>

        {/* Recent Grades */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg border border-slate-100 dark:border-slate-700 overflow-hidden">
          <div className="bg-white dark:bg-slate-800 px-6 py-4 border-b border-teal-100 dark:border-teal-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              {d.recentGradesTitle}
            </h2>
          </div>
          <div className="p-6">
            {recentGrades.length > 0 ? (
              <div className="space-y-4">
                {recentGrades.slice(0, 5).map((grade: any) => (
                  <div key={grade.submission_id} className="group rounded-xl bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-700 dark:to-slate-600 border border-slate-200 dark:border-slate-600 p-4 hover:shadow-md transition-all duration-300">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex-1">
                        <p className="font-semibold text-slate-900 dark:text-white">{grade.assignment_title || t.common.assignment}</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{grade.subject || t.common.subject}</p>
                      </div>
                      <div className="text-right">
                        <span className={`text-lg font-bold px-4 py-2 rounded-xl ${
                          grade.grade ? "bg-gradient-to-r from-teal-500 to-teal-500 text-white shadow-lg shadow-teal-200 dark:shadow-teal-900/50" : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400"
                        }`}>
                          {grade.grade || (grade.score ?? t.common.pending)}
                        </span>
                        {grade.score != null && <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{grade.score} {t.common.points}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <BarChart3 className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                <p className="text-slate-500 dark:text-slate-400">{d.noGradedSubmissions}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* School Announcements */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg border border-slate-100 dark:border-slate-700 overflow-hidden">
          <div className="bg-white dark:bg-slate-800 px-6 py-4 border-b border-teal-100 dark:border-teal-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              {d.announcementsTitle}
            </h2>
          </div>
          <div className="p-6">
            {announcements.length > 0 ? (
              <div className="space-y-4 max-h-80 overflow-y-auto pr-2">
                {announcements.map((announcement: any) => (
                  <div key={announcement.announcement_id} className="rounded-xl bg-white dark:bg-slate-800 border border-teal-100 dark:border-teal-800 p-5 hover:shadow-md transition-all duration-300">
                    <div className="flex items-center gap-2 mb-2">
                      <p className="font-semibold text-slate-900 dark:text-white">{announcement.title}</p>
                      {(announcement.is_urgent || announcement.kind === "URGENT_ALERT") && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30 px-2 py-0.5 rounded-full">
                          {announcement.kind === "URGENT_ALERT" ? "Alert" : "Urgent"}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{announcement.body}</p>
                    {announcement.created_at && (
                      <p className="text-xs text-slate-400 dark:text-slate-500 mt-3 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(announcement.created_at).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Bell className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                <p className="text-slate-500 dark:text-slate-400">{d.noAnnouncements}</p>
              </div>
            )}
          </div>
        </div>

        {/* Attendance Summary */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg border border-slate-100 dark:border-slate-700 overflow-hidden">
          <div className="bg-white dark:bg-slate-800 px-6 py-4 border-b border-teal-100 dark:border-teal-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              {d.attendanceSummaryTitle}
            </h2>
          </div>
          <div className="p-6">
            <div className="space-y-6">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{d.overallAttendance}</span>
                  <span className="text-2xl font-bold text-slate-900 dark:text-white">{attendanceSummary.percentage}%</span>
                </div>
                <div className="h-3 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-teal-500 to-teal-700 rounded-full transition-all duration-700 ease-out"
                    style={{ width: `${Math.max(attendanceSummary.percentage, 5)}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="rounded-xl bg-white dark:bg-slate-800 p-4 text-center border border-teal-100 dark:border-teal-800 hover:shadow-md transition-all duration-300">
                  <div className="w-10 h-10 rounded-full bg-teal-100 dark:bg-teal-900/50 flex items-center justify-center mx-auto mb-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                  </div>
                  <p className="text-xs font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-wide">{t.common.present}</p>
                  <p className="text-2xl font-bold text-teal-700 dark:text-teal-500">{attendanceSummary.present}</p>
                </div>
                <div className="rounded-xl bg-gradient-to-br from-red-50 to-teal-50 dark:from-red-900/20 dark:to-teal-900/20 p-4 text-center border border-red-100 dark:border-red-800 hover:shadow-md transition-all duration-300">
                  <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/50 flex items-center justify-center mx-auto mb-2">
                    <XCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
                  </div>
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-wide">{t.common.absent}</p>
                  <p className="text-2xl font-bold text-red-600 dark:text-red-500">{attendanceSummary.total - attendanceSummary.present}</p>
                </div>
                <div className="rounded-xl bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-700 dark:to-slate-600 p-4 text-center border border-slate-200 dark:border-slate-600 hover:shadow-md transition-all duration-300">
                  <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-600 flex items-center justify-center mx-auto mb-2">
                    <Users className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                  </div>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wide">{t.common.total}</p>
                  <p className="text-2xl font-bold text-slate-700 dark:text-slate-200">{attendanceSummary.total}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg border border-slate-100 dark:border-slate-700 overflow-hidden">
        <div className="bg-white dark:bg-slate-800 px-6 py-4 border-b border-teal-100 dark:border-teal-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            {d.quickActionsTitle}
          </h2>
        </div>
        <div className="p-6">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
            <a href="/student/lesson-plans" className="group flex flex-col items-center gap-3 p-5 rounded-2xl bg-white dark:bg-slate-800 border border-teal-100 dark:border-teal-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
                <FileText className="w-6 h-6 text-white" />
              </div>
              <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">{d.lessonPlans}</span>
            </a>
            <a href="/student/assignments" className="group flex flex-col items-center gap-3 p-5 rounded-2xl bg-white dark:bg-slate-800 border border-teal-100 dark:border-teal-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-400 to-teal-500 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
                <FileText className="w-6 h-6 text-white" />
              </div>
              <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">{d.assignments}</span>
            </a>
            <a href="/student/grades" className="group flex flex-col items-center gap-3 p-5 rounded-2xl bg-white dark:bg-slate-800 border border-teal-100 dark:border-teal-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-400 to-teal-500 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
                <BarChart3 className="w-6 h-6 text-white" />
              </div>
              <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">{d.viewGrades}</span>
            </a>
            <a href="/student/learning" className="group flex flex-col items-center gap-3 p-5 rounded-2xl bg-white dark:bg-slate-800 border border-teal-100 dark:border-teal-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-400 to-teal-600 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
                <Play className="w-6 h-6 text-white" />
              </div>
              <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">{d.learning}</span>
            </a>
            <a href="/student/messages" className="group flex flex-col items-center gap-3 p-5 rounded-2xl bg-white dark:bg-slate-800 border border-teal-100 dark:border-teal-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-400 to-teal-500 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
                <MessageSquare className="w-6 h-6 text-white" />
              </div>
              <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">{d.messages}</span>
            </a>
            <a href="/student/notes" className="group flex flex-col items-center gap-3 p-5 rounded-2xl bg-white dark:bg-slate-800 border border-teal-100 dark:border-teal-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-400 to-teal-500 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
                <Library className="w-6 h-6 text-white" />
              </div>
              <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">{t.nav.notes}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
