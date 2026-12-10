import { API_BASE } from './api-base';

export { API_BASE };

export class StudentApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'StudentApiError';
  }
}

export async function studentApi<T>(
  path: string,
  token: string,
  options: RequestInit = {},
): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as {
        error?: string;
        message?: string;
        details?: string[];
      };
      message = body.details?.join(' | ') || body.error || body.message || message;
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new StudentApiError(message, response.status);
  }

  if (response.status === 204 || response.headers.get('content-type')?.includes('application/json') !== true) {
    return null as T;
  }
  return (await response.json()) as T;
}

export const jsonBody = (body: unknown) => JSON.stringify(body);
