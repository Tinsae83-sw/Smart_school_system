/**
 * Authentication utilities for role-based access control
 */

export type UserRole = 
  | 'STUDENT'
  | 'TEACHER'
  | 'PARENT'
  | 'PRINCIPAL'
  | 'VP_ACADEMIC'
  | 'VP_ADMINISTRATION'
  | 'DEPARTMENT_HEAD'
  | 'PTSA_REPRESENTATIVE'
  | 'SIC_MEMBER'
  | 'FINANCIAL_OFFICER'
  | 'ADMIN'
  | 'REGISTRAR';

export interface AuthConfig {
  tokenKey: string;
  userKey: string;
  loginPath: string;
  dashboardPath: string;
}

export interface PasswordChangeSession {
  role: UserRole;
  token: string;
  user: Record<string, unknown>;
}

const PASSWORD_CHANGE_SESSION_KEY = 'password_change_session';

/**
 * Cookie-session sentinel.
 *
 * The durable credential is the httpOnly `sts_session` cookie set by the
 * backend at login. JavaScript cannot read it, so instead of persisting the
 * JWT in web storage we keep it in memory for the current tab and return
 * this sentinel from getToken() when a session hint (stored user data)
 * exists. The backend treats an unrecognized Bearer token as a signal to
 * fall back to the session cookie, so `Authorization: Bearer <sentinel>`
 * headers keep working everywhere without exposing the real JWT.
 */
export const COOKIE_SESSION_TOKEN = 'cookie-session';

export function isCookieSessionToken(token: string | null | undefined): boolean {
  return token === COOKIE_SESSION_TOKEN;
}

// Real JWT held in memory for the current tab only (never persisted).
let memoryAuth: { role: UserRole; token: string } | null = null;

export const AUTH_CONFIGS: Record<UserRole, AuthConfig> = {
  STUDENT: {
    tokenKey: 'student_token',
    userKey: 'student_name',
    loginPath: '/login',
    dashboardPath: '/student',
  },
  TEACHER: {
    tokenKey: 'teacher_token',
    userKey: 'teacher_name',
    loginPath: '/login',
    dashboardPath: '/teacher',
  },
  PARENT: {
    tokenKey: 'parent_token',
    userKey: 'parent_name',
    loginPath: '/login',
    dashboardPath: '/parent',
  },
  PRINCIPAL: {
    tokenKey: 'principal_token',
    userKey: 'principal_user',
    loginPath: '/login',
    dashboardPath: '/principal',
  },
  VP_ACADEMIC: {
    tokenKey: 'vp_academic_token',
    userKey: 'vp_academic_user',
    loginPath: '/login',
    dashboardPath: '/vp-academic',
  },
  VP_ADMINISTRATION: {
    tokenKey: 'vp_admin_token',
    userKey: 'vp_admin_user',
    loginPath: '/login',
    dashboardPath: '/vp-administration',
  },
  DEPARTMENT_HEAD: {
    tokenKey: 'dept_head_token',
    userKey: 'dept_head_user',
    loginPath: '/login',
    dashboardPath: '/department-head',
  },
  PTSA_REPRESENTATIVE: {
    tokenKey: 'ptsa_rep_token',
    userKey: 'ptsa_rep_user',
    loginPath: '/login',
    dashboardPath: '/ptsa-representative',
  },
  SIC_MEMBER: {
    tokenKey: 'sic_member_token',
    userKey: 'sic_member_user',
    loginPath: '/login',
    dashboardPath: '/sic-member',
  },
  FINANCIAL_OFFICER: {
    tokenKey: 'finance_token',
    userKey: 'finance_user',
    loginPath: '/login',
    dashboardPath: '/finance',
  },
  ADMIN: {
    tokenKey: 'admin_token',
    userKey: 'admin_user',
    loginPath: '/login',
    dashboardPath: '/admin',
  },
  REGISTRAR: {
    tokenKey: 'registrar_token',
    userKey: 'registrar_user',
    loginPath: '/login',
    dashboardPath: '/registeral',
  },
};

export function setPasswordChangeSession(session: PasswordChangeSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PASSWORD_CHANGE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Session storage may be unavailable in private browsing modes.
  }
}

export function getPasswordChangeSession(): PasswordChangeSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PASSWORD_CHANGE_SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    const role = session?.role as UserRole | undefined;
    if (!role || typeof session?.token !== 'string' || !AUTH_CONFIGS[role]) return null;
    return {
      role,
      token: session.token,
      user: session.user && typeof session.user === 'object' ? session.user : {}
    };
  } catch {
    return null;
  }
}

export function clearPasswordChangeSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PASSWORD_CHANGE_SESSION_KEY);
  } catch {
    // Session storage may be unavailable in private browsing modes.
  }
}

/**
 * Read auth data from both localStorage and sessionStorage for a specific role.
 */
function getStorageValue(key: string): string | null {
  if (typeof window === 'undefined') return null;

  try {
    const fromLocal = window.localStorage.getItem(key);
    if (fromLocal) return fromLocal;
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function setStorageValue(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // sessionStorage can still preserve the session when localStorage is unavailable
  }
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // localStorage already preserved the session
  }
}

function removeStorageValue(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage may be disabled by browser privacy settings
  }
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Storage may be disabled by browser privacy settings
  }
}

/**
 * Read the expiry timestamp from a JWT without trusting it for API authorization.
 */
export function getTokenExpiry(token: string): number | null {
  if (typeof window === 'undefined') return null;

  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const decoded = JSON.parse(window.atob(padded));
    return typeof decoded.exp === 'number' ? decoded.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string): boolean {
  const expiry = getTokenExpiry(token);
  return expiry === null || expiry <= Date.now();
}

/**
 * Get authentication token from storage for a specific role
 */
export function getToken(role: UserRole): string | null {
  const config = AUTH_CONFIGS[role];

  if (memoryAuth?.role === role) {
    if (isTokenExpired(memoryAuth.token)) {
      memoryAuth = null;
    } else {
      return memoryAuth.token;
    }
  }

  // Legacy sessions may still have a JWT in web storage; honour it until
  // it expires, but new logins no longer write it there.
  const stored = getStorageValue(config.tokenKey);
  if (stored) {
    if (isTokenExpired(stored)) {
      clearAuth(role);
      return null;
    }
    return stored;
  }

  // No readable token: if user data exists for this role, the httpOnly
  // session cookie is the credential. Return the sentinel so callers that
  // build `Bearer` headers or check truthiness keep working.
  if (getStorageValue(config.userKey)) {
    return COOKIE_SESSION_TOKEN;
  }

  return null;
}

/**
 * Get user data from storage for a specific role
 */
export function getUser(role: UserRole): any {
  if (typeof window === 'undefined') return null;
  const config = AUTH_CONFIGS[role];
  const userStr = getStorageValue(config.userKey);
  if (!userStr) return null;
  try {
    return JSON.parse(userStr);
  } catch {
    return userStr; // Return as string if not JSON
  }
}

/**
 * Merge changed profile details into the stored user data for a role
 */
export function updateStoredUser(role: UserRole, changes: Record<string, unknown>): void {
  const user = getUser(role);
  if (!user || typeof user !== 'object') return;
  setStorageValue(AUTH_CONFIGS[role].userKey, JSON.stringify({ ...user, ...changes }));
}

/**
 * Check if user is authenticated for a specific role
 */
export function isAuthenticated(role: UserRole): boolean {
  return getToken(role) !== null;
}

/**
 * Get the first authenticated role from localStorage
 */
export function getAuthenticatedRole(): UserRole | null {
  for (const role of Object.keys(AUTH_CONFIGS) as UserRole[]) {
    if (isAuthenticated(role)) {
      return role;
    }
  }
  return null;
}

export function isDualRoleParentUser(
  role: UserRole | null,
  user: { is_dual_role_parent?: boolean; has_parent_profile?: boolean } | null
): boolean {
  if (!role || role === 'PARENT' || role === 'STUDENT') return false;
  if (typeof user?.is_dual_role_parent === 'boolean') return user.is_dual_role_parent;
  return user?.has_parent_profile === true;
}

export function shouldShowParentViewLink(
  role: UserRole | null,
  user: { is_dual_role_parent?: boolean; has_parent_profile?: boolean } | null
): boolean {
  const staffRoles: UserRole[] = [
    'TEACHER',
    'REGISTRAR',
    'DEPARTMENT_HEAD',
    'VP_ACADEMIC',
    'VP_ADMINISTRATION',
    'FINANCIAL_OFFICER',
  ];
  return role !== null && staffRoles.includes(role) && isDualRoleParentUser(role, user);
}

/**
 * Resolve the session to use for the Parent portal (/parent/*).
 * Supports both primary PARENT users and dual-role staff users who have a
 * linked Parent profile (`has_parent_profile: true`).
 */
export function getParentViewSession(): {
  role: UserRole;
  token: string;
  user: any;
  isDualRoleStaff: boolean;
} | null {
  const parentToken = getToken('PARENT');
  if (parentToken) {
    return {
      role: 'PARENT',
      token: parentToken,
      user: getUser('PARENT'),
      isDualRoleStaff: false,
    };
  }
  const activeRole = getAuthenticatedRole();
  if (!activeRole || activeRole === 'STUDENT') return null;
  const user = getUser(activeRole);
  const token = getToken(activeRole);
  if (!token || !user?.has_parent_profile) return null;
  return {
    role: activeRole,
    token,
    user,
    isDualRoleStaff: true,
  };
}

/**
 * Clear authentication data for a specific role
 */
export function clearAuth(role: UserRole): void {
  if (typeof window === 'undefined') return;
  const config = AUTH_CONFIGS[role];
  if (memoryAuth?.role === role) memoryAuth = null;
  removeStorageValue(config.tokenKey);
  removeStorageValue(config.userKey);
}

/**
 * Store authentication data for a specific role
 */
export function setAuth(role: UserRole, token: string, user: any): void {
  if (typeof window === 'undefined') return;
  
  // Clear all existing auth data before setting new auth
  clearAllAuth();
  
  const config = AUTH_CONFIGS[role];
  memoryAuth = { role, token };
  if (typeof user === 'object') {
    setStorageValue(config.userKey, JSON.stringify(user));
  } else {
    setStorageValue(config.userKey, user);
  }

  window.dispatchEvent(new Event('school-session-started'));
}

/**
 * Clear all authentication data for all roles
 */
export function clearAllAuth(): void {
  if (typeof window === 'undefined') return;
  memoryAuth = null;
  Object.values(AUTH_CONFIGS).forEach(config => {
    removeStorageValue(config.tokenKey);
    removeStorageValue(config.userKey);
  });
  removeStorageValue('token');
  removeStorageValue(PASSWORD_CHANGE_SESSION_KEY);
}

/**
 * Get redirect path based on authenticated role
 */
export function getRedirectPath(): string {
  const role = getAuthenticatedRole();
  if (!role) return '/login';
  return AUTH_CONFIGS[role].dashboardPath;
}
