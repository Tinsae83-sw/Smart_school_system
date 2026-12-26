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
    strokeWidth={1.7}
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
        className={`group relative flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-200 ${
          active
            ? "bg-white/10 text-white shadow-inner"
            : "text-teal-100/70 hover:bg-white/5 hover:text-white"
        }`}
      >
        {active && (
          <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-amber-400" />
        )}
        <span className={active ? "text-amber-300" : "text-teal-200/60 group-hover:text-teal-100"}>
          {item.icon}
        </span>
        <span className="flex-1">{t[item.labelKey]}</span>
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
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-teal-100 border-t-teal-700"/>
          <p className="text-sm font-medium text-slate-600">
            {t.loadingPage}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">

      {/* MOBILE BACKDROP */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR — deep teal */}
      <aside
        data-app-sidebar
        className={`fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col bg-gradient-to-b from-teal-500 via-teal-600 to-teal-700 shadow-2xl transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* decorative glow */}
        <div className="pointer-events-none absolute -left-16 top-24 h-48 w-48 rounded-full bg-teal-300/25 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 bottom-40 h-40 w-40 rounded-full bg-emerald-300/15 blur-3xl" />

        {/* BRAND */}
        <div className="relative flex h-20 shrink-0 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-white/40">
            <img
              src="/school-logo.jpg"
              alt="Yekatit School Logo"
              className="h-full w-full object-contain"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
          </div>

          <div className="min-w-0 flex-1">
  <h2 className="!text-white truncate text-[15px] font-extrabold uppercase leading-tight tracking-wide">
    Yekatit 25/67 Secondary School
  </h2>

            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-teal-100">
              {t.principalPanel}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="rounded-lg p-2 text-white/50 transition hover:bg-white/10 hover:text-white lg:hidden"
          >
            ✕
          </button>
        </div>

        {/* NAVIGATION */}
        <nav
          aria-label="Principal navigation"
          className="relative flex-1 space-y-6 overflow-y-auto px-4 py-6"
        >
          <div>
            <p className="px-4 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-teal-300/50">
              Main Navigation
            </p>
            <div className="space-y-1">{mainNav.map(renderNavLink)}</div>
          </div>

          <div>
            <p className="px-4 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-teal-300/50">
              System
            </p>
            <div className="space-y-1">{systemNav.map(renderNavLink)}</div>
          </div>
        </nav>

        {/* USER PROFILE */}
        <div className="relative shrink-0 border-t border-white/10 p-4">
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-teal-600 text-sm font-bold text-white shadow-md">
              {principalUser?.full_name?.charAt(0)?.toUpperCase() || "P"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-white">
                {principalUser?.full_name || "Principal"}
              </p>
              <p className="mt-0.5 truncate text-xs text-teal-200/70">
                {principalUser?.role || "PRINCIPAL"}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-2 text-white/50 transition hover:bg-rose-500/20 hover:text-rose-300"
            >
              <Icon>
                <path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4"/>
                <path d="M10 17l5-5-5-5M15 12H3"/>
              </Icon>
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between px-1">
            <p className="text-[10px] text-white-200/50">
              Yekatit 25/67 Secondary School
            </p>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Online
            </span>
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <div className="min-h-screen min-w-0 lg:pl-[272px]">

        {/* HEADER */}
        <header
          data-app-navbar
          className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/70 bg-white/85 px-4 shadow-sm backdrop-blur-xl sm:px-6 lg:px-8"
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={sidebarOpen}
              className="rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 lg:hidden"
            >
              <Icon>
                <path d="M4 6h16M4 12h16M4 18h16"/>
              </Icon>
            </button>

            <div>
              <p className="text-sm font-bold text-slate-800">
                Principal Dashboard
              </p>
              <p className="hidden text-xs text-slate-400 sm:block">
                {new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <NotificationCenter role="PRINCIPAL" />
            <ThemeToggle />
            <div className="hidden text-right md:block">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                Signed in as
              </p>
              <p className="text-xs font-semibold text-slate-700">
                {principalUser?.full_name || "Principal"}
              </p>
            </div>

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-teal-700 text-xs font-bold text-white shadow-sm ring-2 ring-teal-100">
              {principalUser?.full_name?.charAt(0)?.toUpperCase() || "P"}
            </div>

            <div className="hidden h-8 w-px bg-slate-200 sm:block"/>

            <LanguageToggle/>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="min-h-[calc(100vh-64px)] min-w-0 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[1600px]">
            {children}
          </div>
        </main>

        {/* FOOTER */}
        <footer className="border-t border-slate-200 bg-white px-6 py-4">
          <div className="flex flex-col items-center justify-between gap-1 text-xs text-slate-400 sm:flex-row">
            <p>© {new Date().getFullYear()} Yekatit 25/67 Secondary School. All rights reserved.</p>
            <p className="font-medium text-teal-700/70">Smart School Management System</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
