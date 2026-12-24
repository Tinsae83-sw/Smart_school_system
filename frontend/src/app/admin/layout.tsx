"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AUTH_CONFIGS, getAuthenticatedRole, getUser } from "@/lib/auth";
import { logout as endSession } from "@/lib/session";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationCenter from "@/components/NotificationCenter";
import LanguageToggle from "@/components/LanguageToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminTranslation } from "@/translations/admin";

type AdminUser = { full_name?: string };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  const tr = useAdminTranslation();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const role = getAuthenticatedRole();
    if (role !== "ADMIN") {
      router.replace(role ? AUTH_CONFIGS[role].dashboardPath : "/login");
      return;
    }

    setUser(getUser("ADMIN"));
    setAllowed(true);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  if (loading || !allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-teal-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      {sidebarOpen && (
        <button
          type="button"
          aria-label={tr("adminCloseNavigation")}
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-700 dark:bg-slate-800 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-6 py-5 dark:border-slate-700">
          <div className="h-10 w-10 overflow-hidden rounded-xl bg-teal-700">
            <Image src="/school-logo.jpg" alt={tr("schoolLogo")} width={40} height={40} className="h-full w-full object-cover" />
          </div>
          <div>
            <p className="text-sm font-bold">Yekatit 25/67</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{tr("systemAdministratorPanel")}</p>
          </div>
        </div>
        <nav className="flex-1 px-4 py-4">
          <Link
            href="/admin"
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
              pathname === "/admin"
                ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300"
                : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zm9.75 0a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zm-9.75 9.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 018.25 20.25H6A2.25 2.25 0 013.75 18v-2.25zm9.75 0a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
            </svg>
            {tr("dashboard")}
          </Link>
          <Link
            href="/admin/users"
            className={`mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
              pathname.startsWith("/admin/users")
                ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300"
                : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.34 9.34 0 004.125-.96 3 3 0 00-5.533-2.548M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766v-.106a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm6.375 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
            </svg>
            {tr("users")}
          </Link>
          <Link href="/admin/sessions" className={`mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${pathname.startsWith("/admin/sessions") ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
            {tr("sessions")}
          </Link>
          <Link href="/admin/roles" className={`mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${pathname.startsWith("/admin/roles") ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
            {tr("rolesPermissions")}
          </Link>
          <Link href="/admin/guardianship" className={`mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${pathname.startsWith("/admin/guardianship") ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
            {tr("guardianship")}
          </Link>
          <Link href="/admin/settings" className={`mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${pathname.startsWith("/admin/settings") ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
            {tr("settings")}
          </Link>
          <Link href="/admin/analytics" className={`mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${pathname.startsWith("/admin/analytics") ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
            {tr("analytics")}
          </Link>
          <Link href="/admin/audit-logs" className={`mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${pathname.startsWith("/admin/audit-logs") ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
            {tr("auditLogs")}
          </Link>
          <Link href="/admin/communications" className={`mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${pathname.startsWith("/admin/communications") ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
            {tr("communications")}
          </Link>
          <Link href="/admin/notifications" className={`mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${pathname.startsWith("/admin/notifications") ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
            {tr("notifications")}
          </Link>
          <Link href="/admin/backups" className={`mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${pathname.startsWith("/admin/backups") ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
            {tr("backups")}
          </Link>
        </nav>
        <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-700">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-3 dark:bg-slate-700">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-700 dark:bg-teal-900 dark:text-teal-300">
              {user?.full_name?.charAt(0)?.toUpperCase() || "A"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user?.full_name || tr("systemAdministrator")}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr("systemAdministrator")}</p>
            </div>
            <button type="button" onClick={() => endSession()} title={tr("signOut")} aria-label={tr("signOut")} className="text-slate-400 transition hover:text-rose-500">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-slate-200 bg-white/80 px-6 backdrop-blur-md dark:border-slate-700 dark:bg-slate-800/80">
          <button type="button" aria-label={tr("adminOpenNavigation")} className="lg:hidden" onClick={() => setSidebarOpen(true)}>
            <svg className="h-6 w-6 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
            </svg>
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-3">
            <NotificationCenter />
            <LanguageToggle />
            <ThemeToggle />
            <span className="hidden text-xs text-slate-500 dark:text-slate-400 sm:inline">
              {new Date().toLocaleDateString(language === "am" ? "am-ET" : "en-US", {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </span>
          </div>
        </header>
        <main className="p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
