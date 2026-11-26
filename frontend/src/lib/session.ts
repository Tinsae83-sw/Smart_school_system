import { API_BASE } from './api';
import { clearAllAuth, getAuthenticatedRole, getToken } from './auth';

export type SessionEndReason = 'logged-out' | 'expired';

const PROTECTED_PREFIXES = [
  '/admin',
  '/student',
  '/teacher',
  '/parent',
  '/principal',
  '/vp-academic',
  '/vp-administration',
  '/department-head',
  '/ptsa-representative',
  '/sic-member',
  '/finance'
];

let redirecting = false;

export function isProtectedPath(pathname: string): boolean {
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
  clearAllAuth();
  window.dispatchEvent(new Event('school-session-ended'));
  redirectToLogin('expired');
}

export function logout(): void {
  if (typeof window === 'undefined') return;

  const role = getAuthenticatedRole();
  const token = role ? getToken(role) : null;

  if (token) {
    // Keep the request alive during the hard redirect so the server revokes the token.
    void fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'include',
      keepalive: true
    }).catch(() => {
      // Local authentication is still cleared if the network is unavailable.
    });
  }

  clearAllAuth();
  window.dispatchEvent(new Event('school-session-ended'));
  redirectToLogin('logged-out');
}
