"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BadgeDollarSign, ClipboardList, FileText, KeyRound, LogOut, PieChart, Receipt, RefreshCcw, Settings, Wallet } from "lucide-react";
import LanguageToggle from "@/components/LanguageToggle";
import NotificationCenter from "@/components/NotificationCenter";
import ParentViewSidebarLink from "@/components/ParentViewSidebarLink";
import ThemeToggle from "@/components/ThemeToggle";
import { getUser, isAuthenticated } from "@/lib/auth";
import { logout as endSession } from "@/lib/session";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAdministrationTranslations } from "@/translations/vp-administration";
import { financeModuleTranslations } from "@/translations/finance-module";

type FinanceUser = {
  full_name?: string;
  email?: string;
};

export default function FinanceLayout({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  const t = vpAdministrationTranslations[language].financePage;
  const mt = financeModuleTranslations[language === "am" ? "am" : "en"];
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<FinanceUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("overview");
  const navItems = [
    { section: "overview", label: t.financialOverview, icon: Wallet, href: "/finance" },
    { section: "income", label: t.income, icon: ArrowDownLeft, href: "/finance/income" },
    { section: "expenditures", label: t.expenditures, icon: ArrowUpRight, href: "/finance/expenditures" },
    { section: "transactions", label: t.allTransactions, icon: ArrowLeftRight, href: "/finance/transactions" },
    { section: "requests", label: t.purchaseRequests, icon: ClipboardList, href: "/finance/requests" },
    { section: "budget", label: mt.budgetOverview, icon: PieChart, href: "/finance/budget" },
    { section: "fees", label: mt.feeStructures, icon: Receipt, href: "/finance/fees" },
    { section: "reconciliation", label: mt.reconciliation, icon: RefreshCcw, href: "/finance/reconciliation" },
    { section: "report", label: t.report, icon: FileText, href: "/finance/report" },
    { section: "settings", label: t.settings, icon: Settings, href: "/finance/settings" },
  ];

  useEffect(() => {
    if (!isAuthenticated("FINANCIAL_OFFICER")) {
      router.replace("/login");
      return;
    }

    setUser(getUser("FINANCIAL_OFFICER"));
    setLoading(false);
  }, [pathname, router]);

  useEffect(() => {
    const segment = pathname.split("/")[2];
    setActiveSection(["income", "expenditures", "transactions", "requests", "budget", "fees", "reconciliation", "report", "settings"].includes(segment) ? segment : "overview");
  }, [pathname]);

  function handleLogout() {
    endSession();
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        <span className="mr-3 h-5 w-5 animate-spin rounded-full border-2 border-[#0F5257] border-t-transparent" />
        Loading your finance workspace...
      </div>
    );
  }

  return (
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
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.workspace}</p>
            </div>
            <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
              <svg className="w-5 h-5 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <ParentViewSidebarLink onClick={() => setSidebarOpen(false)} />
          <nav aria-label={t.workspace} className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
            {navItems.map(({ section, label, icon: Icon, href }) => {
              const isActive = activeSection === section;
              return (
                <a
                  key={section}
                  href={href}
                  onClick={() => setSidebarOpen(false)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  <span className={isActive ? "text-teal-600 dark:text-teal-400" : "text-slate-400 dark:text-slate-500"}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  {label}
                </a>
              );
            })}
            <a
              href="/sessions"
              onClick={() => setSidebarOpen(false)}
              aria-current={pathname === "/sessions" ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                pathname === "/sessions"
                  ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <span className={pathname === "/sessions" ? "text-teal-600 dark:text-teal-400" : "text-slate-400 dark:text-slate-500"}>
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25A2.25 2.25 0 015.25 3h13.5A2.25 2.25 0 0121 5.25z" />
                </svg>
              </span>
              {language === "am" ? "የእኔ ክፍለ-ጊዜያት" : "My sessions"}
            </a>
            <a
              href="/change-password"
              onClick={() => setSidebarOpen(false)}
              aria-current={pathname === "/change-password" ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                pathname === "/change-password"
                  ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <span className={pathname === "/change-password" ? "text-teal-600 dark:text-teal-400" : "text-slate-400 dark:text-slate-500"}>
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              </span>
              {language === "am" ? "የይለፍ ቃል ዳግም ማስጀመር" : "Reset password"}
            </a>
          </nav>

          <div className="border-t border-slate-200 dark:border-slate-700 px-4 py-4">
            <div className="flex items-center gap-3 rounded-xl bg-slate-100 dark:bg-slate-700 px-3 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-100 dark:bg-teal-900 text-teal-700 dark:text-teal-300 text-sm font-bold">
                {user?.full_name?.charAt(0)?.toUpperCase() || "F"}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{user?.full_name || "Finance Officer"}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">FINANCIAL OFFICER</p>
              </div>
              <button onClick={handleLogout} title={t.signOut} className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition">
                <LogOut className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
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
          <p className="hidden text-sm font-medium text-slate-500 dark:text-slate-400 lg:block">
            {pathname === "/finance" ? t.financialOverview : t.workspace}
          </p>
          <div className="flex-1" />
          <div className="flex items-center gap-3">
            <NotificationCenter role="FINANCIAL_OFFICER" />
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
  );
}
