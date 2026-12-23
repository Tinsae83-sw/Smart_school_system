"use client";

import { useEffect } from "react";
import { API_BASE } from "@/lib/api";
import { getAuthenticatedRole, getToken } from "@/lib/auth";
import { expireSession } from "@/lib/session";

function requestUrl(input: RequestInfo | URL): URL | null {
  try {
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return new URL(rawUrl, window.location.origin);
  } catch {
    return null;
  }
}

function isBackendRequest(url: URL): boolean {
  const apiUrl = new URL(API_BASE, window.location.origin);
  const apiPath = apiUrl.pathname.replace(/\/+$/, "") || "/";

  if (url.origin !== apiUrl.origin) return false;
  if (apiPath === "/") return true;
  return url.pathname === apiPath || url.pathname.startsWith(`${apiPath}/`);
}

function mergeHeaders(input: RequestInfo | URL, init?: RequestInit): Headers {
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
  return headers;
}

export default function ApiAuthInterceptor() {
  useEffect(() => {
    const browserWindow = window as typeof window & { __apiAuthFetch?: typeof window.fetch };
    if (browserWindow.__apiAuthFetch) return;

    const originalFetch = window.fetch.bind(window);

    const authenticatedFetch: typeof window.fetch = async (input, init) => {
      const url = requestUrl(input);
      const headers = mergeHeaders(input, init);
      const hasAuthorization = headers.has("Authorization");
      const role = getAuthenticatedRole();
      const token = role ? getToken(role) : null;
      const isBackend = url ? isBackendRequest(url) : false;
      const apiPath = new URL(API_BASE, window.location.origin).pathname.replace(/\/+$/, "") || "/";

      const endpointPath = apiPath === "/" ? url?.pathname || "" : url?.pathname.slice(apiPath.length) || "";
      const unauthenticatedEndpoint = endpointPath === "/auth/login" ||
        endpointPath === "/auth/forgot-password" ||
        endpointPath === "/auth/reset-password" ||
        endpointPath === "/auth/verify-otp" ||
        endpointPath.startsWith("/public");

      if (isBackend && token && !hasAuthorization && !unauthenticatedEndpoint) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      // Send the httpOnly session cookie on every backend request. Requests
      // that explicitly set credentials (e.g. omit) keep their own value.
      const requestInit: RequestInit = { ...init, headers };
      if (isBackend && requestInit.credentials === undefined) {
        requestInit.credentials = "include";
      }

      const response = await originalFetch(input, requestInit);

      if (
        response.status === 401 &&
        isBackend &&
        (hasAuthorization || Boolean(token) || Boolean(role)) &&
        !unauthenticatedEndpoint
      ) {
        expireSession();
      }

      return response;
    };

    browserWindow.__apiAuthFetch = authenticatedFetch;
    window.fetch = authenticatedFetch;

    return () => {
      if (window.fetch === authenticatedFetch) {
        window.fetch = originalFetch;
      }
      delete browserWindow.__apiAuthFetch;
    };
  }, []);

  return null;
}
