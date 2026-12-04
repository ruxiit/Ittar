import { getApiBaseUrl } from '@/config/index';

export interface ApiErrorPayload {
  error?: string;
  message?: string;
  resource?: string;
  code?: string;
  modeDegrade?: boolean;
  [key: string]: unknown;
}

export class ApiError extends Error {
  status: number;
  resource?: string;
  code?: string;
  modeDegrade: boolean;
  data?: ApiErrorPayload;

  constructor(status: number, message: string, data?: ApiErrorPayload) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.resource = typeof data?.resource === 'string' ? data.resource : undefined;
    this.code = typeof data?.code === 'string' ? data.code : undefined;
    this.modeDegrade = Boolean(data?.modeDegrade);
    this.data = data;
  }
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem('ittar_token');
  } catch {
    return null;
  }
}

export function resolveApiUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const cleanBase = getApiBaseUrl().replace(/\/+$/, '');
  const cleanRoot = cleanBase.replace(/\/api$/, '');
  if (pathOrUrl.startsWith('/api/')) {
    return `${cleanRoot}${pathOrUrl}`;
  }
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${cleanBase}${normalizedPath}`;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {}
): Promise<T> {
  const { skipAuth = false, headers: customHeaders, body, ...rest } = options;
  const headers = new Headers(customHeaders);

  if (!skipAuth) {
    const token = getAuthToken();
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(resolveApiUrl(path), {
    ...rest,
    body,
    headers,
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }

  if (!response.ok) {
    const payload = (parsed && typeof parsed === 'object' ? parsed : {}) as ApiErrorPayload;
    const msg =
      (typeof payload.message === 'string' && payload.message) ||
      (typeof payload.error === 'string' && payload.error) ||
      `HTTP ${response.status}`;
    throw new ApiError(response.status, msg, payload);
  }

  return parsed as T;
}

export async function apiDownloadBlob(
  pathOrUrl: string,
  fallbackFilename: string,
  options: { skipAuth?: boolean } = {}
): Promise<void> {
  const headers = new Headers();
  if (!options.skipAuth) {
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const response = await fetch(resolveApiUrl(pathOrUrl), { headers });
  if (!response.ok) {
    let payload: ApiErrorPayload = {};
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore non-json
    }
    const msg =
      (typeof payload.message === 'string' && payload.message) ||
      (typeof payload.error === 'string' && payload.error) ||
      `HTTP ${response.status}`;
    throw new ApiError(response.status, msg, payload);
  }

  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fallbackFilename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
}
