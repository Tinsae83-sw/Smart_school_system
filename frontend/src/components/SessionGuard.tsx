"use client";

import { useCallback, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { API_BASE } from "@/lib/api";
import { getAuthenticatedRole, getToken, getTokenExpiry, isCookieSessionToken } from "@/lib/auth";
import { expireSession, isProtectedPath, isSessionPath, logout } from "@/lib/session";

const SERVER_CHECK_INTERVAL_MS = 60_000;

export default function SessionGuard() {
  const pathname = usePathname();
  const verificationInFlight = useRef(false);
  const lastPathname = useRef(pathname);

  const checkSession = useCallback(async (verifyWithServer = true) => {
    if (typeof window === "undefined" || !isProtectedPath(window.location.pathname)) {
      return;
    }

    const role = getAuthenticatedRole();
    if (!role) {
      expireSession();
      return;
    }
    const token = getToken(role);

    // Cookie sessions have no client-readable token; the server verifies
    // the httpOnly cookie instead. Real JWTs still get a local expiry check.
    if (token && !isCookieSessionToken(token)) {
      const expiry = getTokenExpiry(token);
      if (expiry === null || expiry <= Date.now()) {
        expireSession();
        return;
      }
    }

    if (!verifyWithServer || verificationInFlight.current) return;
    verificationInFlight.current = true;

    try {
      const response = await fetch(`${API_BASE}/auth/verify`, {
        method: "GET",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
        credentials: "include"
      });

      const currentRole = getAuthenticatedRole();
      const currentToken = currentRole ? getToken(currentRole) : null;
      if (currentToken !== token) return;

      if (response.status === 401 || response.status === 403) {
        expireSession();
        return;
      }

      if (response.ok) {
        const payload = await response.json().catch(() => null);
        if (payload?.valid === false) expireSession();
      }
    } catch {
      // A temporary network failure must not destroy an otherwise valid local session.
    } finally {
      verificationInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    lastPathname.current = pathname;
    void checkSession(false);
  }, [pathname, checkSession]);

  useEffect(() => {
    let expiryTimer: ReturnType<typeof setTimeout> | undefined;

    const scheduleExpiryCheck = () => {
      if (expiryTimer) clearTimeout(expiryTimer);
      const role = getAuthenticatedRole();
      const token = role ? getToken(role) : null;
      const expiry = token ? getTokenExpiry(token) : null;
      if (expiry) {
        expiryTimer = setTimeout(() => void checkSession(false), Math.max(0, expiry - Date.now()));
      }
    };

    const handlePopState = () => {
      const previousPath = lastPathname.current;
      const nextPath = window.location.pathname;

      if (
        previousPath &&
        isSessionPath(previousPath) &&
        !isSessionPath(nextPath) &&
        getAuthenticatedRole()
      ) {
        void logout();
        return;
      }

      window.setTimeout(() => void checkSession(false), 0);
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void checkSession();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void checkSession();
    };
    const handleFocus = () => void checkSession();
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key.endsWith("_token") || event.key === "token") {
        void checkSession(false);
      }
    };

    scheduleExpiryCheck();
    void checkSession();

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("school-session-ended", scheduleExpiryCheck);
    window.addEventListener("school-session-started", scheduleExpiryCheck);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const serverCheckInterval = window.setInterval(() => void checkSession(), SERVER_CHECK_INTERVAL_MS);

    return () => {
      if (expiryTimer) clearTimeout(expiryTimer);
      window.clearInterval(serverCheckInterval);
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("school-session-ended", scheduleExpiryCheck);
      window.removeEventListener("school-session-started", scheduleExpiryCheck);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [checkSession]);

  return null;
}
