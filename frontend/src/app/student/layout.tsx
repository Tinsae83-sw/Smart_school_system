"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { StudentContext, authHeaders, BACKEND_URL } from "./StudentContext";
import { isAuthenticated, getUser, getToken } from "@/lib/auth";
import { expireSession, logout as endSession } from "@/lib/session";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationCenter from "@/components/NotificationCenter";
import LanguageToggle from "@/components/LanguageToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import { studentTranslations } from "@/translations/student";

const navItems = [
  { href: "/student", labelKey: "dashboard", icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 5a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" },
  { href: "/student/assignments", labelKey: "assignments", icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" },
  { href: "/student/grades", labelKey: "grades", icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" },
  { href: "/student/exams", labelKey: "exams", icon: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" },
  { href: "/student/attendance", labelKey: "attendance", icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" },
  { href: "/student/lesson-plans", labelKey: "lessonPlans", icon: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" },
  { href: "/student/evaluations", labelKey: "evaluations", icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
  { href: "/student/conduct", labelKey: "conduct", icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" },
  { href: "/student/messages", labelKey: "messages", icon: "M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" },
  { href: "/student/notifications", labelKey: "notifications", icon: "M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.058-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" },
  { href: "/student/notes", labelKey: "notes", icon: "M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" },
  { href: "/student/profile", labelKey: "profile", icon: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" },
  { href: "/student/id-card", labelKey: "idCard", icon: "M2.25 6.75A2.25 2.25 0 014.5 4.5h15a2.25 2.25 0 012.25 2.25v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75zm4.5 3.75h3m-3 3h6m3-4.5h3m-3 3h3" },
];

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [token, setToken] = useState("");
  const [profile, setProfile] = useState<any>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const isPublicEvaluationPage = pathname?.startsWith("/student/evaluations/") ?? false;
  const { language } = useLanguage();
  const t = studentTranslations[language === "am" ? "am" : "en"];

  // Redirect to login if no token
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (isPublicEvaluationPage) {
      setLoading(false);
      return;
    }
    
    // Check authentication - no development bypass
    if (!isAuthenticated('STUDENT')) {
      router.push("/login");
      return;
    }

    const savedToken = getToken('STUDENT');
    if (savedToken) {
      setToken(savedToken);
    } else {
      setLoading(false);
    }
  }, [isPublicEvaluationPage, router]);

  // Load profile and unread notifications count when token or path changes
  useEffect(() => {
    if (token) {
      loadProfile();
      loadUnreadCount();
    }
  }, [token, pathname]);

  async function doAuthFetch(path: string, options: RequestInit = {}) {
    if (!token) throw new Error("Not authenticated.");
    
    const isFormData = options.body instanceof FormData;
    const headers: Record<string, string> = {
      ...((options.headers as Record<string, string>) || {}),
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      Authorization: `Bearer ${token}`,
    };

    const response = await fetch(`${BACKEND_URL}${path}`, {
      ...options,
      headers,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      // For auth errors, mark with special flag
      if (response.status === 401 || response.status === 403) {
        const authError = new Error(data.error || "Invalid or expired token") as any;
        authError.isAuthError = true;
        throw authError;
      }
      throw new Error(data.error || "Request failed.");
    }
    return data;
  }

  async function loadProfile() {
    try {
      setLoading(true);
      const data = await doAuthFetch("/api/student/profile");
      setProfile(data);
    } catch (error: any) {
      // Clear auth and redirect on token errors
      if (error.isAuthError || 
          error.message?.includes('Invalid or expired token') || 
          error.message?.includes('No token provided') ||
          error.message?.includes('Session expired')) {
        expireSession();
        return;
      }
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  async function loadUnreadCount() {
    if (!token) return;
    try {
      const data = await doAuthFetch("/api/student/notifications");
      if (Array.isArray(data)) {
        setUnreadCount(data.filter((n: any) => !n.read).length);
      }
    } catch {
      // ignore
    }
  }

  function logout() {
    setToken("");
    setProfile(null);
    endSession();
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-navy-200 border-t-teal-600 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600 dark:text-slate-400">{t.common.loading}</p>
        </div>
      </div>
    );
  }

  if (isPublicEvaluationPage) {
    return <>{children}</>;
  }

  return (
    <StudentContext.Provider
      value={{
        token,
        profile,
        unreadCount,
        authFetch: doAuthFetch,
        logout,
        refreshProfile: loadProfile,
        refreshUnreadCount: loadUnreadCount,
      }}
    >
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        {sidebarOpen && (
          <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* Sidebar */}
        <aside
          data-app-sidebar
          className={`fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 transform transition-transform duration-200 lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-700 px-6 py-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-600 text-white overflow-hidden">
                <img src="/school-logo.jpg" alt="School Logo" className="w-full h-full object-cover" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Yekatit 25/67</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.common.student}</p>
              </div>
              <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
                <svg className="w-5 h-5 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
              {navItems.map((item) => {
                const isActive = pathname === item.href || (item.href !== "/student" && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
                    }`}
                  >
                    <span className={isActive ? "text-teal-600 dark:text-teal-400" : "text-slate-400 dark:text-slate-500"}>
                      <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                      </svg>
                    </span>
                    {t.nav[item.labelKey as keyof typeof t.nav]}
                  </Link>
                );
              })}
              <Link
                href="/sessions"
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  pathname === "/sessions"
                    ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <span className={pathname === "/sessions" ? "text-teal-600 dark:text-teal-400" : "text-slate-400 dark:text-slate-500"}>
                  <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25A2.25 2.25 0 015.25 3h13.5A2.25 2.25 0 0121 5.25z" />
                  </svg>
                </span>
                {language === "am" ? "የእኔ ክፍለ-ጊዜያት" : "My sessions"}
              </Link>
              <Link
                href="/change-password"
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  pathname === "/change-password"
                    ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <span className={pathname === "/change-password" ? "text-teal-600 dark:text-teal-400" : "text-slate-400 dark:text-slate-500"}>
                  <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <rect x="4.5" y="10.5" width="15" height="10.5" rx="2.25" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 10.5V7.125a3.75 3.75 0 117.5 0V10.5m-3.75 4.125v2.25" />
                  </svg>
                </span>
                {language === "am" ? "የይለፍ ቃል ዳግም ማስጀመር" : "Reset password"}
              </Link>
            </nav>

            <div className="border-t border-slate-200 dark:border-slate-700 px-4 py-4">
              <div className="flex items-center gap-3 rounded-xl bg-slate-100 dark:bg-slate-700 px-3 py-3">
                <Link
                  href="/student/notifications"
                  title="View Notifications"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-100 dark:bg-teal-900 text-teal-700 dark:text-teal-300 text-sm font-bold"
                >
                  {profile?.full_name?.charAt(0)?.toUpperCase() || "S"}
                </Link>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{profile?.full_name || t.common.student}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{profile?.student_number || t.common.student}</p>
                </div>
                <button onClick={logout} title={t.common.logout} className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Main content */}
        <div className="lg:pl-72">
          <header data-app-navbar className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 backdrop-blur-md px-6">
            <button className="lg:hidden" onClick={() => setSidebarOpen(true)}>
              <svg className="w-6 h-6 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>
            <div className="flex-1" />
            <div className="flex items-center gap-3">
              <NotificationCenter role="STUDENT" />
              <LanguageToggle />
              <ThemeToggle />
              <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
                {new Date().toLocaleDateString(language === "am" ? "am-ET" : "en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
              </span>
            </div>
          </header>

          <main data-app-content className="p-6 max-w-7xl mx-auto">
            {children}
          </main>
        </div>
      </div>
    </StudentContext.Provider>
  );
}
