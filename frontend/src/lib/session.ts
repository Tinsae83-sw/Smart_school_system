import { API_BASE } from './api';
import { clearAllAuth, getAuthenticatedRole, getToken } from './auth';

export type SessionEndReason = 'logged-out' | 'expired';

const PROTECTED_PREFIXES = [
  '/admin',
  '/sessions',
  '/leave',
  '/student',
  '/teacher',
  '/parent',
  '/principal',
  '/vp-academic',
  '/vp-administration',
  '/department-head',
  '/ptsa-representative',
  '/sic-member',
  '/finance',
  '/registeral'
];

const PUBLIC_PREFIXES = [
  '/student/evaluations/'
];

let redirecting = false;
let logoutInProgress = false;

export function isProtectedPath(pathname: string): boolean {
  const isPublic = PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  );
  if (isPublic) return false;

  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isSessionPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function redirectToLogin(reason: SessionEndReason): void {
  if (typeof window === 'undefined' || redirecting) return;
  redirecting = true;
  window.location.replace(`/login?reason=${encodeURIComponent(reason)}`);
}

export function expireSession(): void {
  if (typeof window === 'undefined') return;
  clearAllAuth();
  window.dispatchEvent(new Event('school-session-ended'));
  redirectToLogin('expired');
}

export async function logout(): Promise<void> {
  if (typeof window === 'undefined' || logoutInProgress) return;
  logoutInProgress = true;

  const role = getAuthenticatedRole();
  const token = role ? getToken(role) : null;

  clearAllAuth();
  window.dispatchEvent(new Event('school-session-ended'));

  try {
    if (token) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 4000);

      try {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          credentials: 'include',
          keepalive: true,
          signal: controller.signal
        });
      } catch {
        // Local authentication is still cleared if the network is unavailable.
      } finally {
        window.clearTimeout(timeout);
      }
    }
  } finally {
    redirectToLogin('logged-out');
    logoutInProgress = false;
  }
}
