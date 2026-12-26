import { getAuthenticatedRole, getToken } from './auth';

export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE || "http://localhost:5000/api")
  .replace(/\/+$/, "");
export const API_ORIGIN = API_BASE.replace(/\/api\/?$/, "");
export const SIC_API_BASE = API_BASE.endsWith("/sic")
  ? API_BASE
  : `${API_BASE}/sic`;
export const PRINCIPAL_API_BASE = API_BASE.endsWith("/principal")
  ? API_BASE
  : `${API_BASE}/principal`;
export const PTSA_API_BASE = API_BASE.endsWith("/ptsa")
  ? API_BASE
  : `${API_BASE}/ptsa`;
export const DEPARTMENT_HEAD_API_BASE = `${API_BASE}/department-head`;
export const ADMIN_API_BASE = `${API_BASE}/admin`;
export const PARENT_API_BASE = `${API_BASE}/parent`;
export const VP_ACADEMIC_API_BASE = `${API_BASE}/vp-academic`;
export const VP_ADMINISTRATION_API_BASE = API_BASE.endsWith("/vp-administration")
  ? API_BASE
  : `${API_BASE}/vp-administration`;

/**
 * Get authentication token from localStorage
 */
function getAuthToken(): string | null {
  const role = getAuthenticatedRole();
  return role ? getToken(role) : null;
}

/**
 * Create API headers with authentication
 */
function createHeaders(): HeadersInit {
  const token = getAuthToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  return headers;
}

/**
 * Generic API fetch wrapper with authentication
 */
async function apiFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const url = `${API_BASE}${endpoint}`;
  const headers = createHeaders();
  
  const config: RequestInit = {
    ...options,
    credentials: options.credentials ?? 'include',
    headers: {
      ...headers,
      ...options.headers,
    },
  };
  
  return fetch(url, config);
}

/**
 * SIC Member API helper - authenticated fetch against /api/sic
 */
export function sicFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const token = getToken('SIC_MEMBER');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return fetch(`${SIC_API_BASE}${endpoint}`, {
    ...options,
    credentials: options.credentials ?? 'include',
    headers: {
      ...headers,
      ...(options.headers as Record<string, string> | undefined),
    },
  });
}

/**
 * VP Administration API helper
 */
export const vpAdminApi = {
  get: (endpoint: string) => apiFetch(`/vp-administration${endpoint}`, { method: 'GET' }),
  post: (endpoint: string, data: any) => apiFetch(`/vp-administration${endpoint}`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  put: (endpoint: string, data: any) => apiFetch(`/vp-administration${endpoint}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  delete: (endpoint: string) => apiFetch(`/vp-administration${endpoint}`, { method: 'DELETE' }),
  request: (method: string, endpoint: string, data?: any) => {
    const config: RequestInit = { method: method.toUpperCase() };
    if (data) {
      config.body = JSON.stringify(data);
    }
    return apiFetch(`/vp-administration${endpoint}`, config);
  },
};

export const financeApi = {
  get: (endpoint: string) => apiFetch(`/finance${endpoint}`, { method: 'GET' }),
  post: (endpoint: string, data: unknown) => apiFetch(`/finance${endpoint}`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  put: (endpoint: string, data: unknown) => apiFetch(`/finance${endpoint}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
};

/**
 * Department Head API helper
 */
export const departmentHeadApi = {
  get: (endpoint: string) => apiFetch(`/department-head${endpoint}`, { method: 'GET' }),
  post: (endpoint: string, data?: unknown) => apiFetch(`/department-head${endpoint}`, {
    method: 'POST',
    body: data === undefined ? undefined : JSON.stringify(data),
  }),
  put: (endpoint: string, data: unknown) => apiFetch(`/department-head${endpoint}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
};

/**
 * PTSA Representative API helper - authenticated fetch against /api/ptsa
 */
export function ptsaFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const url = `${PTSA_API_BASE}${endpoint}`;
  const headers = createHeaders();
  return fetch(url, {
    ...options,
    credentials: options.credentials ?? 'include',
    headers: {
      ...headers,
      ...(options.headers as Record<string, string> | undefined),
    },
  });
}

/**
 * Administrator (registrar) API helper
 */
export const adminApi = {
  get: (endpoint: string) => apiFetch(`/admin${endpoint}`, { method: 'GET' }),
  post: (endpoint: string, data?: unknown) => apiFetch(`/admin${endpoint}`, {
    method: 'POST',
    body: data === undefined ? undefined : JSON.stringify(data),
  }),
  put: (endpoint: string, data: unknown) => apiFetch(`/admin${endpoint}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  patch: (endpoint: string, data: unknown) => apiFetch(`/admin${endpoint}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  }),
  delete: (endpoint: string) => apiFetch(`/admin${endpoint}`, { method: 'DELETE' }),
};

/**
 * Principal API helper (explicitly uses PRINCIPAL role token)
 */
export const principalApi = {
  request: (method: string, endpoint: string, data?: unknown) => {
    const token = getToken('PRINCIPAL');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return fetch(`${PRINCIPAL_API_BASE}${endpoint}`, {
      method: method.toUpperCase(),
      credentials: 'include',
      headers,
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  },
  get: (endpoint: string) => principalApi.request('GET', endpoint),
  post: (endpoint: string, data?: unknown) => principalApi.request('POST', endpoint, data),
  put: (endpoint: string, data?: unknown) => principalApi.request('PUT', endpoint, data),
  delete: (endpoint: string, data?: unknown) => principalApi.request('DELETE', endpoint, data),
};

/**
 * Admissions API helper (multipart-aware)
 */
export const admissionsApi = {
  get: (endpoint: string) => apiFetch(`/admissions${endpoint}`, { method: 'GET' }),
  post: (endpoint: string, data?: unknown) => apiFetch(`/admissions${endpoint}`, {
    method: 'POST',
    body: data === undefined ? undefined : JSON.stringify(data),
  }),
  patch: (endpoint: string, data: unknown) => apiFetch(`/admissions${endpoint}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  }),
  put: (endpoint: string, data: unknown) => apiFetch(`/admissions${endpoint}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  delete: (endpoint: string, data?: unknown) => apiFetch(`/admissions${endpoint}`, {
    method: 'DELETE',
    body: data === undefined ? undefined : JSON.stringify(data),
  }),
  upload: async (endpoint: string, formData: FormData) => {
    const token = getAuthToken();
    const headers: HeadersInit = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return fetch(`${API_BASE}/admissions${endpoint}`, { method: 'POST', credentials: 'include', headers, body: formData });
  },
  downloadUrl: (documentId: number) => `${API_BASE}/admissions/documents/${documentId}/download`,
};

/**
 * Own-profile API helper - works for whichever role is signed in
 */
export const profileApi = {
  get: () => apiFetch('/auth/profile', { method: 'GET' }),
  update: (data: { first_name: string; middle_name: string; last_name: string; phone_number?: string }) => apiFetch('/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  uploadPhoto: (file: File) => {
    const token = getAuthToken();
    const headers: HeadersInit = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const formData = new FormData();
    formData.append('file', file);
    return fetch(`${API_BASE}/auth/profile/photo`, { method: 'POST', credentials: 'include', headers, body: formData });
  },
  removePhoto: () => apiFetch('/auth/profile/photo', { method: 'DELETE' }),
  changePassword: (data: { currentPassword: string; newPassword: string; confirmPassword: string }) =>
    apiFetch('/auth/change-password', { method: 'POST', body: JSON.stringify(data) }),
};

/**
 * VP Academic API helper
 */
export const vpAcademicApi = {
  get: (endpoint: string) => apiFetch(`/vp-academic${endpoint}`, { method: 'GET' }),
  post: (endpoint: string, data: any) => apiFetch(`/vp-academic${endpoint}`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  put: (endpoint: string, data: any) => apiFetch(`/vp-academic${endpoint}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  delete: (endpoint: string) => apiFetch(`/vp-academic${endpoint}`, { method: 'DELETE' }),
  request: (method: string, endpoint: string, data?: any) => {
    const config: RequestInit = { method: method.toUpperCase() };
    if (data) {
      config.body = JSON.stringify(data);
    }
    return apiFetch(`/vp-academic${endpoint}`, config);
  },
};

/**
 * Resolve a backend file path (e.g. "/uploads/materials/x.pdf") to an
 * absolute URL that includes the auth token as a query parameter, since
 * <img>/<a> consumers cannot send Authorization headers. Absolute http(s)
 * URLs are returned unchanged.
 */
export function resolveFileUrl(path?: string | null): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;

  const url = path.startsWith('/') ? `${API_ORIGIN}${path}` : `${API_ORIGIN}/${path}`;

  if (path.startsWith('/uploads/')) {
    const token = getAuthToken();
    if (token) {
      return `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
    }
  }
  return url;
}

/**
 * Download a file through an authenticated fetch and trigger a browser
 * download. Use for API endpoints (e.g. /api/ptsa/reports/:id/download)
 * that require an Authorization header.
 */
async function fetchAuthenticatedFileResponse(pathOrUrl: string, failureLabel: string): Promise<Response> {
  const url = /^https?:\/\//i.test(pathOrUrl)
    ? pathOrUrl
    : `${API_ORIGIN}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`;

  const res = await fetch(url, { headers: createHeaders(), credentials: 'include' });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || `${failureLabel} failed with status ${res.status}`);
  }

  return res;
}

export async function fetchAuthenticatedFile(pathOrUrl: string): Promise<Blob> {
  return (await fetchAuthenticatedFileResponse(pathOrUrl, 'File request')).blob();
}

export async function downloadAuthenticatedFile(pathOrUrl: string, fallbackName = 'download'): Promise<void> {
  const res = await fetchAuthenticatedFileResponse(pathOrUrl, 'Download');
  const blob = await res.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  try {
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="?([^";]+)"?/);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = match ? match[1] : fallbackName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    window.URL.revokeObjectURL(objectUrl);
  }
}

export default apiFetch;
