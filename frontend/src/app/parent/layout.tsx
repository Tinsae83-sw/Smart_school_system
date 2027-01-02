"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { ParentContext, authHeaders, resolveBackendUrl } from "./ParentContext";
import { AUTH_CONFIGS, getParentViewSession, getUser, type UserRole } from "@/lib/auth";
import { expireSession, logout as endSession } from "@/lib/session";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationCenter from "@/components/NotificationCenter";
import LanguageToggle from "@/components/LanguageToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import { parentTranslations } from "@/translations/parent";

const navItems = [
  { href: "/parent", labelKey: "dashboard", icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 5a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" },
  { href: "/parent/grades", labelKey: "grades", icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" },
  { href: "/parent/attendance", labelKey: "attendance", icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" },
  { href: "/parent/assignments", labelKey: "assignments", icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" },
  { href: "/parent/conduct", labelKey: "conduct", icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" },
  { href: "/parent/messages", labelKey: "messages", icon: "M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" },
  { href: "/parent/notifications", labelKey: "notifications", icon: "M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.058-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" },
  { href: "/parent/conferences", labelKey: "conferences", icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" },
  { href: "/parent/support", labelKey: "support", icon: "M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" },
  { href: "/parent/profile", labelKey: "profile", icon: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" },
  { href: "/parent/child-association", labelKey: "childAssociation", icon: "M12 4.5v15m7.5-7.5h-15" },
];

export default function ParentLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { language } = useLanguage();
  const t = parentTranslations[language === "am" ? "am" : "en"];
  const [token, setToken] = useState("");
  const [staffRole, setStaffRole] = useState<UserRole | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [linkedChildren, setLinkedChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Early return for login page to bypass all auth logic
  if (pathname === '/login') {
    return <>{children}</>;
  }

  // Load token from storage (supports primary PARENT and dual-role staff)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const session = getParentViewSession();
    if (session) {
      setToken(session.token);
      setStaffRole(session.isDualRoleStaff ? session.role : null);
    }
    setLoading(false);
  }, []);

  // Redirect to login only when there is truly no saved parent/dual-role auth
  useEffect(() => {
    if (!loading) {
      const session = getParentViewSession();
      if (!session) {
        router.replace('/login');
      }
    }
  }, [loading, router]);

  // Only load data if token exists
  useEffect(() => {
    if (!token) return;
    loadProfile();
    loadChildren();
  }, [token]);



  async function doAuthFetch(path: string, options: RequestInit = {}) {
    if (!token) throw new Error("Not authenticated.");

    const headers = new Headers(options.headers);
    headers.set('Authorization', `Bearer ${token}`);

    // Set Content-Type to application/json if body is present
    if (options.body) {
      headers.set('Content-Type', 'application/json');
    }

    try {
      const response = await fetch(resolveBackendUrl(path), {
        ...options,
        headers,
      });

      console.log('[ParentLayout] Response status:', response.status);

      if (!response.ok) {
        const data = await response.json();
        console.log('[ParentLayout] Error response:', data);
        throw new Error(data.error || 'Request failed');
      }

      return await response.json();
    } catch (error: any) {
      console.log('[ParentLayout] Fetch error:', error.message);
      if (error.message?.includes('Invalid or expired token') || 
          error.message?.includes('No token provided') ||
          error.message?.includes('Token expired')) {
        error.isAuthError = true;
      }
      throw error;
    }
  }

  async function loadProfile() {
    try {
      const data = await doAuthFetch("/api/parent/profile");
      if (data) {
        setProfile(data);
        const userPayload = {
          ...data,
          full_name: data.full_name || data.name || '',
          email: data.email || '',
          phone_number: data.phone_number || '',
          preferred_language: data.preferred_language || 'English',
          relationship: data.relationship || 'Guardian',
          address: data.address || '',
        };
        if (typeof window !== 'undefined' && !staffRole) {
          window.localStorage.setItem('parent_name', JSON.stringify(userPayload));
        }
      }
    } catch (error: any) {
      if (error.isAuthError) {
        expireSession();
        return;
      }
      const localUser = getUser('PARENT');
      if (localUser) {
        setProfile(localUser);
      }
    }
  }

  async function loadChildren() {
    try {
      const data = await doAuthFetch("/api/parent/children");
      const childrenArray = data.children || data || [];
      setLinkedChildren(childrenArray);
      if (childrenArray.length && !selectedChildId) {
        setSelectedChildId(childrenArray[0].student_id);
      }
    } catch (error: any) {
      if (error.isAuthError) {
        expireSession();
        return;
      }
    }
  }

  function logout() {
    setToken("");
    setProfile(null);
    setLinkedChildren([]);
    setSelectedChildId(null);
    endSession();
  }

  const selectedChild = linkedChildren.find((c) => c.student_id === selectedChildId) || null;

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

  return (
    <ParentContext.Provider
      value={{
        token,
        profile,
        children: linkedChildren,
        selectedChildId,
        setSelectedChildId,
        selectedChild,
        authFetch: doAuthFetch,
        logout,
        refreshProfile: loadProfile,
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
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{t.layout.schoolName}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {staffRole
                    ? (language === "am" ? "የወላጅ እይታ" : "Parent view")
                    : t.profile.parent}
                </p>
              </div>
              <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
                <svg className="w-5 h-5 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {staffRole && (
              <div className="px-4 pt-3">
                <Link
                  href={AUTH_CONFIGS[staffRole].dashboardPath}
                  className="flex items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-900/30 dark:text-teal-200 dark:hover:bg-teal-900/50"
                >
                  <span aria-hidden="true">←</span>
                  <span>
                    {language === "am"
                      ? `ወደ ${staffRole.replace(/_/g, " ")} ተመለስ`
                      : `Back to ${staffRole.replace(/_/g, " ").toLowerCase()}`}
                  </span>
                </Link>
              </div>
            )}

            {token && selectedChild && (
              <div className="px-4 pt-4 pb-2 border-b border-slate-200 dark:border-slate-700">
                <div className="rounded-xl bg-slate-100 dark:bg-slate-700 p-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 shrink-0 rounded-full bg-teal-100 dark:bg-teal-900 flex items-center justify-center text-teal-700 dark:text-teal-300 font-bold text-sm">
                      {selectedChild.full_name.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 text-sm truncate">{selectedChild.full_name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{selectedChild.class_name}</p>
                      <p className="text-xs text-teal-600 dark:text-teal-400 truncate">{selectedChild.school_name}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
              {navItems.map((item) => {
                const isActive = pathname === item.href || (item.href !== "/parent" && pathname.startsWith(item.href));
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

            {token && (
              <div className="border-t border-slate-200 dark:border-slate-700 px-4 py-4">
                <div className="flex items-center gap-3 rounded-xl bg-slate-100 dark:bg-slate-700 px-3 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-100 dark:bg-teal-900 text-teal-700 dark:text-teal-300 text-sm font-bold">
                    {profile?.full_name?.charAt(0)?.toUpperCase() || "P"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{profile?.full_name || t.profile.parent}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{profile?.relationship || t.profile.parent}</p>
                  </div>
                  <button onClick={logout} title={t.common.logout} className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
                    </svg>
                  </button>
                </div>
              </div>
            )}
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
            {token && linkedChildren.length > 1 && (
              <select
                value={selectedChildId || ""}
                onChange={(e) => setSelectedChildId(Number(e.target.value))}
                className="max-w-[12rem] sm:max-w-xs rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {linkedChildren.map((child) => (
                  <option key={child.student_id} value={child.student_id}>
                    {child.full_name} ({child.class_name})
                  </option>
                ))}
              </select>
            )}
            <div className="flex-1" />
            <div className="flex items-center gap-3">
              <NotificationCenter role="PARENT" />
              <LanguageToggle />
              <ThemeToggle />
              {!token && (
                <button
                  onClick={() => router.push('/login')}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
                >
                  {t.common.login}
                </button>
              )}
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
    </ParentContext.Provider>
  );
}
