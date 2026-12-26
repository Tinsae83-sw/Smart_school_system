"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";

import {
  isAuthenticated,
  getUser,
  clearAuth,
} from "@/lib/auth";

import LanguageToggle from "@/components/LanguageToggle";
import NotificationCenter from "@/components/NotificationCenter";
import ThemeToggle from "@/components/ThemeToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import { principalTranslations } from "@/translations/principal";
import { admissionsApi } from "@/lib/api";

type NavItem = {
  labelKey: keyof typeof principalTranslations.en;
  href: string;
  icon: React.ReactNode;
};

const Icon = ({ children }: { children: React.ReactNode }) => (
  <svg
    className="h-5 w-5 shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const navigation: NavItem[] = [
  {
    labelKey: "dashboard",
    href: "/principal",
    icon: <Icon><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></Icon>,
  },
  {
    labelKey: "staffManagement",
    href: "/principal/staff-management",
    icon: <Icon><path d="M16 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></Icon>,
  },
  {
    labelKey: "admissions",
    href: "/principal/admissions",
    icon: <Icon><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M8 9h8"/></Icon>,
  },
  {
    labelKey: "departments",
    href: "/principal/departments",
    icon: <Icon><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></Icon>,
  },
  {
    labelKey: "financialOversight",
    href: "/principal/financial",
    icon: <Icon><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h3"/></Icon>,
  },
  {
    labelKey: "governance",
    href: "/principal/governance",
    icon: <Icon><path d="M12 3L3 8v2h18V8l-9-5z"/><path d="M5 10v9M9 10v9M15 10v9M19 10v9M3 21h18"/></Icon>,
  },
  {
    labelKey: "communications",
    href: "/principal/communications",
    icon: <Icon><path d="M21 11.5a8.5 8.5 0 01-12.3 7.6L3 21l1.9-5.7A8.5 8.5 0 1121 11.5z"/></Icon>,
  },
  {
    labelKey: "reports",
    href: "/principal/reports",
    icon: <Icon><path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/></Icon>,
  },
  {
    labelKey: "grievances",
    href: "/principal/grievances",
    icon: <Icon><path d="M10.3 3.9L2.2 18a2 2 0 001.7 3h16.2a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/><path d="M12 9v4M12 17h.01"/></Icon>,
  },
  {
    labelKey: "schoolSettings",
    href: "/principal/settings",
    icon: <Icon><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 00-1.8.3l-.1.1h-3.4l-.1-.2a1.7 1.7 0 00-1.7-.8l-.2.1-2.9-1.7.1-.2a1.7 1.7 0 00-.3-1.8l-.1-.1v-3.4l.2-.1a1.7 1.7 0 00.8-1.7l-.1-.2 1.7-2.9.2.1a1.7 1.7 0 001.8-.3l.1-.1h3.4l.1.2a1.7 1.7 0 001.7.8l.2-.1 2.9 1.7-.1.2a1.7 1.7 0 00.3 1.8l.1.1z"/></Icon>,
  },
];

const mainNav = navigation.slice(0, 8);
const systemNav = navigation.slice(8);

export default function PrincipalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { language } = useLanguage();
  const t = principalTranslations[language];

  const pathname = usePathname();
  const router = useRouter();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [principalUser, setPrincipalUser] = useState<{
    full_name: string;
    role: string;
  } | null>(null);
  const [pendingAdmissions, setPendingAdmissions] = useState(0);

  useEffect(() => {
    if (!isAuthenticated("PRINCIPAL")) {
      router.replace("/principal/login");
      return;
    }

    const user = getUser("PRINCIPAL");

    if (user) {
      setPrincipalUser(user);
    }

    setLoading(false);
    admissionsApi.get("/applications/pending-count")
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json();
        setPendingAdmissions(body.pending_count || body.data?.pending_count || 0);
      })
      .catch(() => setPendingAdmissions(0));
  }, [router]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? "hidden" : "";

    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  function handleLogout() {
    clearAuth("PRINCIPAL");
    router.replace("/principal/login");
  }

  const isActive = (href: string) => {
    if (href === "/principal") {
      return pathname === "/principal";
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderNavLink = (item: NavItem) => {
    const active = isActive(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setSidebarOpen(false)}
        aria-current={active ? "page" : undefined}
        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
          active
            ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
            : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
        }`}
      >
        <span className={active ? "text-teal-600 dark:text-teal-400" : "text-slate-400 dark:text-slate-500"}>
          {item.icon}
        </span>
        <span className="flex-1 truncate">{t[item.labelKey]}</span>
        {item.href === "/principal/admissions" && pendingAdmissions > 0 && (
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-900">
            {pendingAdmissions}
          </span>
        )}
        {active && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
      </Link>
    );
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-navy-200 border-t-teal-600" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            {t.loadingPage}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100">

      {/* MOBILE BACKDROP */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        data-app-sidebar
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 transform transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-full flex-col">
          {/* BRAND */}
          <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-700 px-6 py-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-navy-600 text-white">
              <img
                src="/school-logo.jpg"
                alt="Yekatit School Logo"
                className="h-full w-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                Yekatit 25/67
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {t.principalPanel}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="ml-auto lg:hidden"
            >
              <svg className="h-5 w-5 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* NAVIGATION */}
          <nav
            aria-label="Principal navigation"
            className="flex-1 space-y-5 overflow-y-auto px-4 py-4"
          >
            <div className="space-y-1">{mainNav.map(renderNavLink)}</div>

            <div className="border-t border-white/10 pt-4">
              <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                System
              </p>
              <div className="space-y-1">{systemNav.map(renderNavLink)}</div>
              <Link
                href="/sessions"
                onClick={() => setSidebarOpen(false)}
                aria-current={pathname === "/sessions" ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  pathname === "/sessions"
                    ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <Icon><path d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25A2.25 2.25 0 015.25 3h13.5A2.25 2.25 0 0121 5.25z"/></Icon>
                <span className="flex-1 truncate">{language === "am" ? "የእኔ ክፍለ-ጊዜያት" : "My sessions"}</span>
              </Link>
              <Link
                href="/change-password"
                onClick={() => setSidebarOpen(false)}
                aria-current={pathname === "/change-password" ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  pathname === "/change-password"
                    ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <Icon><rect x="4.5" y="10.5" width="15" height="10.5" rx="2.25"/><path d="M8.25 10.5V7.125a3.75 3.75 0 117.5 0V10.5m-3.75 4.125v2.25"/></Icon>
                <span className="flex-1 truncate">{language === "am" ? "የይለፍ ቃል ዳግም ማስጀመር" : "Reset password"}</span>
              </Link>
            </div>
          </nav>

          {/* USER PROFILE */}
          <div className="border-t border-slate-200 dark:border-slate-700 px-4 py-4">
            <div className="flex items-center gap-3 rounded-xl bg-slate-100 dark:bg-slate-700 px-3 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-100 dark:bg-teal-900 text-sm font-bold text-teal-700 dark:text-teal-300">
                {principalUser?.full_name?.charAt(0)?.toUpperCase() || "P"}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                  {principalUser?.full_name || "Principal"}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {principalUser?.role || "PRINCIPAL"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="text-slate-400 dark:text-slate-500 transition hover:text-rose-500"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <div className="lg:pl-72">

        {/* HEADER */}
        <header
          data-app-navbar
          className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 backdrop-blur-md px-6"
        >
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={sidebarOpen}
            className="lg:hidden"
          >
            <svg className="h-6 w-6 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
            </svg>
          </button>

          <div className="flex-1" />

          <div className="flex items-center gap-3">
            <NotificationCenter role="PRINCIPAL" />
            <LanguageToggle />
            <ThemeToggle />
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
              {new Date().toLocaleDateString(language === "am" ? "am-ET" : "en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
            </span>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main data-app-content className="p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
