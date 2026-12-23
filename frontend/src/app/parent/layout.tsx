"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { ParentContext, resolveBackendUrl } from "./ParentContext";
import { getUser, getToken } from "@/lib/auth";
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

const SELECTED_CHILD_KEY = "parent_selected_child";

export default function ParentLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { language } = useLanguage();
  const t = parentTranslations[language === "am" ? "am" : "en"];
  const [token, setToken] = useState("");
  const [profile, setProfile] = useState<any>(null);
  const [linkedChildren, setLinkedChildren] = useState<any[]>([]);
  const [childrenStatus, setChildrenStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load token from storage
  useEffect(() => {
    if (typeof window === "undefined") return;

    const savedToken = getToken('PARENT');
    if (savedToken) {
      setToken(savedToken);
    }
    setLoading(false);
  }, []);

  // Redirect to login only when there is truly no saved parent auth
  useEffect(() => {
    if (!loading) {
      const persistedToken = getToken('PARENT');
      if (!persistedToken) {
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


  // Remember the chosen child, so a reload does not jump back to the first one
  useEffect(() => {
    if (selectedChildId) window.localStorage.setItem(SELECTED_CHILD_KEY, String(selectedChildId));
  }, [selectedChildId]);

  const doAuthFetch = useCallback(async (path: string, options: RequestInit = {}) => {
    if (!token) throw new Error("Not authenticated.");

    const headers = new Headers(options.headers);
    headers.set('Authorization', `Bearer ${token}`);

    // Set Content-Type to application/json if body is present
    if (options.body) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(resolveBackendUrl(path), {
      ...options,
      headers,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      const error: any = new Error(data.error || 'Request failed');
      error.isAuthError = response.status === 401;
      throw error;
    }

    return response.json();
  }, [token]);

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
        if (typeof window !== 'undefined') {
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
    setChildrenStatus("loading");
    try {
      const data = await doAuthFetch("/api/parent/children");
      const childrenArray = data.children || data || [];
      setLinkedChildren(childrenArray);
      if (childrenArray.length && !selectedChildId) {
        const remembered = Number(window.localStorage.getItem(SELECTED_CHILD_KEY));
        const child = childrenArray.find((c: any) => c.student_id === remembered) || childrenArray[0];
        setSelectedChildId(child.student_id);
      }
      setChildrenStatus("ready");
    } catch (error: any) {
      if (error.isAuthError) {
        expireSession();
        return;
      }
      setChildrenStatus("failed");
    }
  }

  function logout() {
    setToken("");
    setProfile(null);
    setLinkedChildren([]);
    setSelectedChildId(null);
    window.localStorage.removeItem(SELECTED_CHILD_KEY);
    endSession();
  }

  const selectedChild = linkedChildren.find((c) => c.student_id === selectedChildId) || null;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin mx-auto mb-4"></div>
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
        childrenStatus,
        reloadChildren: loadChildren,
        selectedChildId,
        setSelectedChildId,
        selectedChild,
        authFetch: doAuthFetch,
        logout,
        refreshProfile: loadProfile,
      }}
    >
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
        {/* Top bar */}
        <header data-app-navbar className="fixed top-0 left-0 right-0 z-40 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between px-4 h-16">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                aria-label={t.layout.menu}
                aria-expanded={sidebarOpen}
                className="lg:hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              >
                <svg className="w-6 h-6 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              {/* The logo and the avatar make room for the controls on phones */}
              <div className="hidden sm:flex items-center gap-2">
                <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-orange-700 rounded-lg flex items-center justify-center shadow overflow-hidden">
                  <img src="/school-logo.jpg" alt="School Logo" className="w-full h-full object-cover" />
                  <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 14l9-5-9-5-9 5 9 5z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
                  </svg>
                </div>
                <span className="text-lg font-bold text-slate-900 dark:text-slate-100">{t.layout.schoolName}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <NotificationCenter role="PARENT" />
              <ThemeToggle />
              <LanguageToggle />
              {token ? (
                <>
                  {linkedChildren.length > 1 && (
                    <select
                      value={selectedChildId || ""}
                      onChange={(e) => setSelectedChildId(Number(e.target.value))}
                      aria-label={t.common.chooseChild}
                      className="max-w-[7.5rem] sm:max-w-[14rem] rounded-xl border border-white/20 bg-white/15 px-2 sm:px-3 py-2 text-xs sm:text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-orange-500 [&>option]:bg-white [&>option]:text-black"
                    >
                      {linkedChildren.map((child) => (
                        <option key={child.student_id} value={child.student_id}>
                          {child.full_name} ({child.class_name})
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="hidden sm:block text-right">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{profile?.full_name || t.profile.parent}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{profile?.relationship || ""}</p>
                  </div>
                  <div className="hidden sm:flex w-9 h-9 rounded-full bg-orange-100 dark:bg-orange-900 items-center justify-center text-orange-700 dark:text-orange-300 font-bold text-sm">
                    {profile?.full_name?.charAt(0) || "P"}
                  </div>
                  <button
                    onClick={logout}
                    aria-label={t.common.logout}
                    className="flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 px-2 sm:px-3 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 transition"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    <span className="hidden sm:inline">{t.common.logout}</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={() => router.push('/login')}
                  className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition"
                >
                  {t.common.login}
                </button>
              )}
            </div>
          </div>
        </header>

        {sidebarOpen && (
          <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* Sidebar */}
        <aside
          data-app-sidebar
          className={`fixed top-16 left-0 bottom-0 z-40 w-64 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 overflow-y-auto transition-transform duration-200 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          } lg:translate-x-0`}
        >
          {token && selectedChild && (
            <div className="p-4 border-b border-slate-100 dark:border-slate-700">
              <div className="rounded-2xl bg-white/10 border border-white/15 p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-orange-200 dark:bg-orange-800 flex items-center justify-center text-orange-800 dark:text-orange-200 font-bold text-sm">
                    {selectedChild.full_name.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-white text-sm">{selectedChild.full_name}</p>
                    <p className="text-xs text-white/75">{selectedChild.class_name}</p>
                    <p className="text-xs text-white/75">{selectedChild.school_name}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href || (item.href !== "/parent" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? "bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 border border-orange-100 dark:border-orange-800"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={isActive ? 2 : 1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                  </svg>
                  {t.nav[item.labelKey as keyof typeof t.nav]}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Main content */}
        <main className="lg:ml-64 pt-16 min-h-screen">
          {/* Extra room at the bottom for the floating "Reset password" button */}
          <div className="p-4 pb-24 md:p-6 md:pb-24 lg:p-8 lg:pb-24 max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </ParentContext.Provider>
  );
}
