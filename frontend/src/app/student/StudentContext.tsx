"use client";

import { createContext, useContext } from "react";

const DEFAULT_BACKEND_URL = "https://smart-school-system-1-kevh.onrender.com";
export const BACKEND_URL = (process.env.NEXT_PUBLIC_API_BASE || DEFAULT_BACKEND_URL)
  .replace(/\/api\/?$/, "")
  .replace(/\/+$/, "");

export function resolveBackendUrl(path: string) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${BACKEND_URL}${normalizedPath.startsWith("/api") ? normalizedPath : `/api${normalizedPath}`}`;
}

type StudentContextType = {
  token: string;
  profile: any;
  unreadCount: number;
  authFetch: (path: string, options?: RequestInit) => Promise<any>;
  logout: () => void;
  refreshProfile: () => void;
  refreshUnreadCount: () => void;
};

const defaultContext: StudentContextType = {
  token: "",
  profile: null,
  unreadCount: 0,
  authFetch: async (path: string, options?: RequestInit) => {
    const isFormData = typeof FormData !== "undefined" && options?.body instanceof FormData;
    const headers: Record<string, string> = isFormData ? {} : { "Content-Type": "application/json" };
    const response = await fetch(resolveBackendUrl(path), {
      ...options,
      headers,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || "Request failed");
    }
    return response.json();
  },
  logout: () => {},
  refreshProfile: () => {},
  refreshUnreadCount: () => {},
};

export const StudentContext = createContext<StudentContextType>(defaultContext);

export function useStudent() {
  return useContext(StudentContext);
}

export function authHeaders(token: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export { BACKEND_URL };
