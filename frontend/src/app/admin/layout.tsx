"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Bell,
  DatabaseBackup,
  KeyRound,
  LayoutDashboard,
  Menu,
  MessageSquare,
  MonitorSmartphone,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import { AUTH_CONFIGS, getAuthenticatedRole, getUser } from "@/lib/auth";
import { logout as endSession } from "@/lib/session";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationCenter from "@/components/NotificationCenter";
import LanguageToggle from "@/components/LanguageToggle";
import { ProfileProvider } from "@/components/profile/ProfileContext";
import SidebarProfileCard from "@/components/profile/SidebarProfileCard";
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

  const navItems = [
    { href: "/admin", label: tr("dashboard"), icon: LayoutDashboard, exact: true },
    { href: "/admin/users", label: tr("users"), icon: Users },
    { href: "/sessions", label: language === "am" ? "የእኔ ክፍለ-ጊዜያት" : "My sessions", icon: MonitorSmartphone, exact: true },
    { href: "/admin/roles", label: tr("rolesPermissions"), icon: ShieldCheck },
    { href: "/admin/guardianship", label: tr("guardianship"), icon: UsersRound },
    { href: "/admin/settings", label: tr("settings"), icon: Settings },
    { href: "/admin/analytics", label: tr("analytics"), icon: BarChart3 },
    { href: "/admin/audit-logs", label: tr("auditLogs"), icon: ScrollText },
    { href: "/admin/communications", label: tr("communications"), icon: MessageSquare },
    { href: "/admin/notifications", label: tr("notifications"), icon: Bell },
    { href: "/admin/backups", label: tr("backups"), icon: DatabaseBackup },
    { href: "/change-password", label: language === "am" ? "የይለፍ ቃል ዳግም ማስጀመር" : "Reset password", icon: KeyRound, exact: true },
  ];

  return (
    <ProfileProvider>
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
          data-app-sidebar
          className={`fixed inset-y-0 left-0 z-50 w-72 border-r border-slate-200 bg-white transition-transform duration-200 dark:border-slate-700 dark:bg-slate-800 lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-3 border-b border-slate-200 px-6 py-5 dark:border-slate-700">
              <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-navy-600 text-white">
                <Image src="/school-logo.jpg" alt={tr("schoolLogo")} width={40} height={40} className="h-full w-full object-cover" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Yekatit 25/67</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{tr("systemAdministratorPanel")}</p>
              </div>
              <button type="button" aria-label={tr("adminCloseNavigation")} className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
                <X className="h-5 w-5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-4">
              {navItems.map(({ href, label, icon: Icon, exact }) => {
                const active = exact ? pathname === href : pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setSidebarOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 shrink-0 ${
                        active ? "text-teal-600 dark:text-teal-400" : "text-slate-400 dark:text-slate-500"
                      }`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-700">
              <SidebarProfileCard
                href="/admin/profile"
                fallbackName={user?.full_name || tr("systemAdministrator")}
                role={tr("systemAdministrator")}
                signOutLabel={tr("signOut")}
                tone="dark"
                onNavigate={() => setSidebarOpen(false)}
                onLogout={() => endSession()}
              />
            </div>
          </div>
        </aside>

        <div className="lg:pl-72">
          <header data-app-navbar className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-slate-200 bg-white/80 px-6 backdrop-blur-md dark:border-slate-700 dark:bg-slate-800/80">
            <button type="button" aria-label={tr("adminOpenNavigation")} className="lg:hidden" onClick={() => setSidebarOpen(true)}>
              <Menu className="h-6 w-6 text-slate-600 dark:text-slate-300" aria-hidden="true" />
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
          <main data-app-content className="p-6">{children}</main>
        </div>
      </div>
    </ProfileProvider>
  );
}
