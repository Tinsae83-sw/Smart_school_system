"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { isAuthenticated, getUser } from "@/lib/auth";
import { logout as endSession } from "@/lib/session";
import { vpAcademicApi } from "@/lib/api";
import ThemeToggle from "@/components/ThemeToggle";
import LanguageToggle from "@/components/LanguageToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAcademicTranslations } from "@/translations/vp-academic";

type NavItem = {
  label: string;
  href: string;
  badgeKey?: "lessonPlans" | "exams" | "conflicts";
  icon: React.ReactNode;
};

type VPNotifications = {
  unread_count?: number;
  notifications?: Array<{
    id?: string | number;
    type?: string;
    title: string;
    message: string;
    priority?: string;
    href?: string;
  }>;
  pending_lesson_plans?: number;
  pending_exams?: number;
  conflicts_count?: number;
};

export default function VPAcademicLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { language } = useLanguage();
  const t = vpAcademicTranslations[language];
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [vpUser, setVpUser] = useState<{ full_name: string; role: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifData, setNotifData] = useState<VPNotifications | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const navigationItems: NavItem[] = [
    {
      label: t.dashboard,
      href: "/vp-academic",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
        </svg>
      ),
    },
    {
      label: t.teachers,
      href: "/vp-academic/teachers",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342" />
        </svg>
      ),
    },
    {
      label: t.students,
      href: "/vp-academic/students",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0z" />
        </svg>
      ),
    },
    {
      label: t.courses,
      href: "/vp-academic/courses",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.642A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
        </svg>
      ),
    },
    {
      label: t.timetables,
      href: "/vp-academic/timetables",
      badgeKey: "conflicts",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
        </svg>
      ),
    },
    {
      label: t.exams,
      href: "/vp-academic/exams",
      badgeKey: "exams",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
        </svg>
      ),
    },
    {
      label: t.attendance,
      href: "/vp-academic/attendance",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      label: t.academicReports,
      href: "/vp-academic/reports",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z" />
        </svg>
      ),
    },
    {
      label: t.performanceAnalytics,
      href: "/vp-academic/analytics",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
        </svg>
      ),
    },
    {
      label: language === "am" ? "ክትትል እና መግለጫዎች" : "Supervision & Notices",
      href: "/vp-academic/supervision",
      badgeKey: "lessonPlans",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M11.35 3.836c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m8.9-4.414c.376.023.75.05 1.124.08 1.131.094 1.976 1.057 1.976 2.192V16.5A2.25 2.25 0 0118 18.75h-2.25m-7.5-10.5H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V18.75m-7.5-10.5h6.375c.621 0 1.125.504 1.125 1.125v9.375m-8.25-3l1.5 1.5 3-3.75" />
        </svg>
      ),
    },
    {
      label: language === "am" ? "መገለጫ ቅንብሮች" : "Profile Settings",
      href: "/vp-academic/settings",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
    },
  ];

  const fetchNotifications = useCallback(async () => {
    try {
      const [notifRes, dashRes] = await Promise.all([
        vpAcademicApi.get("/notifications"),
        vpAcademicApi.get("/dashboard"),
      ]);
      const nData = notifRes.ok ? await notifRes.json() : {};
      const dData = dashRes.ok ? await dashRes.json() : {};
      const items = Array.isArray(nData) ? nData : (nData.notifications || []);
      setNotifData({
        unread_count: items.length || nData.unread_count || dData.pending_lesson_plans || 0,
        notifications: items,
        pending_lesson_plans: dData.pending_lesson_plans || 0,
        pending_exams: nData.pending_exams || 0,
        conflicts_count: nData.conflicts_count || 0,
      });
    } catch {
      // keep UI responsive
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isAuthenticated("VP_ACADEMIC")) {
      router.push("/login");
      return;
    }

    const loadUser = () => {
      const user = getUser("VP_ACADEMIC");
      if (user) setVpUser(user);
    };
    loadUser();
    setLoading(false);
    fetchNotifications();

    const timer = window.setInterval(fetchNotifications, 30000);
    const onProfileUpdated = () => loadUser();
    const onOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    window.addEventListener("vp-academic:profile-updated", onProfileUpdated);
    window.addEventListener("vp-academic:refresh-notifications", fetchNotifications);
    document.addEventListener("mousedown", onOutside);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("vp-academic:profile-updated", onProfileUpdated);
      window.removeEventListener("vp-academic:refresh-notifications", fetchNotifications);
      document.removeEventListener("mousedown", onOutside);
    };
  }, [router, fetchNotifications]);

  function getBadgeCount(badgeKey?: NavItem["badgeKey"]): number {
    if (!notifData || !badgeKey) return 0;
    if (badgeKey === "lessonPlans") return notifData.pending_lesson_plans || 0;
    if (badgeKey === "exams") return notifData.pending_exams || 0;
    if (badgeKey === "conflicts") return notifData.conflicts_count || 0;
    return 0;
  }

  function handleLogout() {
    endSession();
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-navy-200 border-t-teal-600 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600 dark:text-slate-400">{t.loading}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100">
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Green Sidebar aligned cleanly with Principal panel */}
      <aside
        data-app-sidebar
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 transform transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 border-b border-white/15 px-6 py-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white overflow-hidden">
              <img src="/school-logo.jpg" alt="School Logo" className="w-full h-full object-cover" />
            </div>
            <div>
              <p className="text-sm font-bold !text-white">Yekatit 25/67</p>
              <p className="text-xs !text-teal-100/80">{t.vpAcademicPanel}</p>
            </div>
            <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
              <svg className="w-5 h-5 text-white/75" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
            {navigationItems.map((item) => {
              const isActive = pathname === item.href || (item.href !== "/vp-academic" && pathname.startsWith(item.href));
              const badge = getBadgeCount(item.badgeKey);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-teal-50 dark:bg-teal-900/30 !text-white"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className={isActive ? "!text-amber-300" : "text-slate-400"}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {badge > 0 && (
                    <span className="inline-flex min-w-[1.35rem] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 text-[11px] font-bold text-slate-900 shadow-sm">
                      {badge > 99 ? "99+" : badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-white/15 px-4 py-4">
            <div className="flex items-center gap-3 rounded-xl bg-white/10 border border-white/15 px-3 py-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400/20 border border-amber-300/35 !text-amber-200 text-sm font-bold">
                {vpUser?.full_name?.charAt(0)?.toUpperCase() || "V"}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold !text-white truncate">{vpUser?.full_name || "VP Academic"}</p>
                <p className="text-[11px] font-medium !text-teal-100/80 uppercase tracking-wide">{vpUser?.role || "VP_ACADEMIC"}</p>
              </div>
              <button onClick={handleLogout} title={t.signOut} className="!text-teal-100/80 hover:!text-rose-300 transition p-1 rounded-lg hover:bg-white/10">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content matching Principal UX */}
      <div className="lg:pl-72">
        <header data-app-navbar className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 backdrop-blur-md px-5">
          <button className="lg:hidden" onClick={() => setSidebarOpen(true)}>
            <svg className="w-6 h-6 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
            </svg>
          </button>
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-300">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
            <span className="font-medium text-white/90">{vpUser?.full_name || "VP Academic"}</span>
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-2.5">
            {/* Notification Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((p) => !p)}
                aria-label="Academic notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
                </svg>
                {(notifData?.unread_count || 0) > 0 && (
                  <span className="absolute -top-1 -right-1 inline-flex min-w-[1.2rem] items-center justify-center rounded-full bg-amber-400 px-1 py-0.5 text-[10px] font-extrabold text-slate-900 shadow">
                    {notifData!.unread_count! > 99 ? "99+" : notifData!.unread_count}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-50 text-slate-900 dark:text-slate-100">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50">
                    <div>
                      <p className="text-sm font-semibold !text-slate-900 dark:!text-slate-100">Academic Notifications</p>
                      <p className="text-xs !text-slate-500 dark:!text-slate-400">
                        {notifData?.pending_lesson_plans || 0} lesson plans awaiting review
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fetchNotifications()}
                      className="text-xs font-medium px-2.5 py-1 rounded-md bg-teal-50 dark:bg-teal-900/40 !text-teal-700 dark:!text-teal-300"
                    >
                      Refresh
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700">
                    {(!notifData?.notifications || notifData.notifications.length === 0) ? (
                      <div className="px-4 py-6 text-center text-xs !text-slate-500">
                        No unread academic alerts.
                      </div>
                    ) : (
                      notifData.notifications.map((n, idx) => (
                        <Link
                          key={n.id || idx}
                          href={n.href || "/vp-academic/supervision"}
                          onClick={() => setNotifOpen(false)}
                          className="block px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700/60"
                        >
                          <p className="text-xs font-semibold !text-teal-700 dark:!text-teal-300">{n.type || "ACADEMIC"}</p>
                          <p className="text-sm font-medium !text-slate-900 dark:!text-slate-100">{n.title}</p>
                          <p className="text-xs !text-slate-500 dark:!text-slate-400">{n.message}</p>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            <LanguageToggle />
            <ThemeToggle />
            <span className="hidden lg:inline text-xs text-slate-300">
              {new Date().toLocaleDateString(language === "am" ? "am-ET" : "en-US", { weekday: "short", month: "short", day: "numeric" })}
            </span>
          </div>
        </header>

        <main data-principal-content data-app-content className="max-w-7xl mx-auto px-4 py-5 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
