"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { getAuthenticatedRole, getUser, UserRole } from "@/lib/auth";
import { logout as endSession } from "@/lib/session";
import { admissionsApi } from "@/lib/api";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationCenter from "@/components/NotificationCenter";
import LanguageToggle from "@/components/LanguageToggle";
import { ProfileProvider, roleLabel } from "@/components/profile/ProfileContext";
import SidebarProfileCard from "@/components/profile/SidebarProfileCard";
import ParentViewSidebarLink from "@/components/ParentViewSidebarLink";
import { useLanguage } from "@/contexts/LanguageContext";
import { useRegistrarTranslation } from "@/translations/registrar";

const ALLOWED_ROLES: UserRole[] = ["PRINCIPAL", "REGISTRAR"];

type NavItem = { label: string; href: string; icon: React.ReactNode };

type SidebarStudent = { student_id: number; name: string; student_number: string | null };
type SidebarClass = { class_id: number; class_name: string; academic_year: string; students: SidebarStudent[] };

const navigation: NavItem[] = [
  {
    label: "Dashboard",
    href: "/registeral",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
      </svg>
    ),
  },
  {
    label: "New Registration",
    href: "/registeral/register",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zM3 19.235v-.11a6.375 6.375 0 0112.75 0v.109A12.318 12.318 0 019.374 21c-2.331 0-4.512-.645-6.374-1.766z" />
      </svg>
    ),
  },
  {
    label: "Applications",
    href: "/registeral/applications",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.25}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
      </svg>
    ),
  },
  {
    label: "Transfers",
    href: "/registeral/transfers",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12h15m-4.5-4.5l4.5 4.5-4.5 4.5M9 7.5L4.5 12 9 16.5" />
      </svg>
    ),
  },
  {
    label: "Transcripts",
    href: "/registeral/transcripts",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12m-3-15H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      </svg>
    ),
  },
];

export default function RegisteralLayout({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  const tr = useRegistrarTranslation();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState<{ full_name?: string; role?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [classGroups, setClassGroups] = useState<{ classes: SidebarClass[]; unassigned: SidebarStudent[] } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const role = getAuthenticatedRole();
    if (!role || !ALLOWED_ROLES.includes(role)) {
      router.push("/login");
      return;
    }
    const u = getUser(role);
    if (u) setUser(u);
    setAllowed(true);
    setLoading(false);

    admissionsApi
      .get("/students-by-class")
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (data?.success) setClassGroups(data.data);
      })
      .catch(() => {});
  }, [router]);

  const studentsPageActive = pathname.startsWith("/registeral/students");

  function handleLogout() {
    endSession();
  }

  if (loading || !allowed) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-navy-200 border-t-teal-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <ProfileProvider>
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100">
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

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
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr("Registrar Panel")}</p>
            </div>
            <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
              <svg className="w-5 h-5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <ParentViewSidebarLink onClick={() => setSidebarOpen(false)} />
          <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
            {navigation.map((item) => {
              const isActive =
                item.href === "/registeral"
                  ? pathname === "/registeral"
                  : pathname.startsWith(item.href);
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
                  <span className={isActive ? "text-teal-600 dark:text-teal-400" : "text-slate-400 dark:text-slate-500"}>{item.icon}</span>
                  {tr(item.label)}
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
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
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
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <rect x="4.5" y="10.5" width="15" height="10.5" rx="2.25" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 10.5V7.125a3.75 3.75 0 117.5 0V10.5m-3.75 4.125v2.25" />
                </svg>
              </span>
              {language === "am" ? "የይለፍ ቃል ዳግም ማስጀመር" : "Reset password"}
            </Link>

            {classGroups && (
              <div className="mt-4 border-t border-slate-200 dark:border-slate-700 pt-4">
                <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {tr("Students by Class")}
                </p>
                <div className="space-y-1">
                  {classGroups.classes.map((cls) => {
                    const isActive = studentsPageActive && new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("class") === String(cls.class_id);
                    return (
                      <Link
                        key={cls.class_id}
                        href={`/registeral/students?class=${cls.class_id}`}
                        onClick={() => setSidebarOpen(false)}
                        className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                          isActive
                            ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                            : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
                        }`}
                      >
                        <svg className="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
                        </svg>
                        <span className="flex-1 truncate text-left">{cls.class_name}</span>
                        <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2 py-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {cls.students.length}
                        </span>
                      </Link>
                    );
                  })}
                  {classGroups.unassigned.length > 0 && (
                    <Link href="/registeral/students?unassigned=1" className="block px-3 pt-3 text-xs text-amber-700 dark:text-amber-300">
                      {tr(`${classGroups.unassigned.length} student(s) not assigned to a class`)}
                    </Link>
                  )}
                </div>
              </div>
            )}
          </nav>

          <div className="border-t border-slate-200 dark:border-slate-700 px-4 py-4">
            <SidebarProfileCard
              href="/registeral/profile"
              fallbackName={user?.full_name || tr("Registrar")}
              role={tr(roleLabel(user?.role))}
              signOutLabel={tr("Sign out")}
              tone="dark"
              onNavigate={() => setSidebarOpen(false)}
              onLogout={handleLogout}
            />
          </div>
        </div>
      </aside>

      <div className="lg:pl-72">
        <header data-app-navbar className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 backdrop-blur-md px-6">
          <button className="lg:hidden" onClick={() => setSidebarOpen(true)}>
            <svg className="w-6 h-6 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
            </svg>
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-3">
            <NotificationCenter />
            <LanguageToggle />
            <ThemeToggle />
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
              {new Date().toLocaleDateString(language === "am" ? "am-ET" : "en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
            </span>
          </div>
        </header>

        <main data-app-content className="p-6">{children}</main>
      </div>
    </div>
    </ProfileProvider>
  );
}
