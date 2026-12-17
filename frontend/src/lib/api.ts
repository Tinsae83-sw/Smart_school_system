import { getAuthenticatedRole, getToken } from './auth';

export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE || "https://smart-school-system-1-kevh.onrender.com/api")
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
};

/**
 * PTSA Representative API helper - authenticated fetch against /api/ptsa
 */
export function ptsaFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const url = `${PTSA_API_BASE}${endpoint}`;
  const headers = createHeaders();
  return fetch(url, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers as Record<string, string> | undefined),
    },
  });
}

/**
 * SIC Member API helper - authenticated fetch against /api/sic
 */
export function sicFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const url = `${SIC_API_BASE}${endpoint}`;
  const headers = createHeaders();
  return fetch(url, {
    ...options,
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
  patch: (endpoint: string, data: unknown) => apiFetch(`/admin${endpoint}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  }),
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
  delete: (endpoint: string) => apiFetch(`/admissions${endpoint}`, { method: 'DELETE' }),
  upload: async (endpoint: string, formData: FormData) => {
    const token = getAuthToken();
    const headers: HeadersInit = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return fetch(`${API_BASE}/admissions${endpoint}`, { method: 'POST', headers, body: formData });
  },
  downloadUrl: (documentId: number) => `${API_BASE}/admissions/documents/${documentId}/download`,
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

export default apiFetch;
