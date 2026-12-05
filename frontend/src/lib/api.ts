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

interface ClientCacheEntry {
  data: unknown;
  expiresAt: number;
}

const responseCache = new Map<string, ClientCacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function getDefaultGetTtlMs(path: string): number {
  const lower = path.toLowerCase();
  if (
    lower.includes('/qr/') ||
    lower.includes('/roster') ||
    lower.includes('/availability') ||
    lower.includes('/seances') ||
    lower.includes('/mocks/progres/') ||
    lower.includes('/mocks/chaos') ||
    lower.includes('/auth/me')
  ) {
    return 0;
  }
  if (lower.includes('/edt/meta')) {
    return 60_000;
  }
  if (lower.includes('/notifications')) {
    return 8_000;
  }
  return 15_000;
}

export function clearApiCache(pathPrefix?: string): void {
  if (!pathPrefix) {
    responseCache.clear();
    inFlightRequests.clear();
    return;
  }
  for (const key of Array.from(responseCache.keys())) {
    if (key.includes(pathPrefix)) {
      responseCache.delete(key);
    }
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean; cacheTtlMs?: number; skipCache?: boolean } = {}
): Promise<T> {
  const {
    skipAuth = false,
    cacheTtlMs,
    skipCache = false,
    headers: customHeaders,
    body,
    ...rest
  } = options;
  const headers = new Headers(customHeaders);

  const token = !skipAuth ? getAuthToken() : null;
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const method = (rest.method ?? 'GET').toUpperCase();
  const url = resolveApiUrl(path);
  const cacheKey = `${token ?? 'anon'}:${url}`;

  if (method !== 'GET') {
    // Invalidate cached GET entries when mutating data so subsequent reads reflect changes immediately.
    if (path.includes('/auth/')) {
      clearApiCache();
    } else if (
      path.includes('/rooms/') ||
      path.includes('/edt') ||
      path.includes('/seances') ||
      path.includes('/academic')
    ) {
      clearApiCache();
    } else {
      for (const key of Array.from(responseCache.keys())) {
        if (!key.includes('/edt/meta')) {
          responseCache.delete(key);
        }
      }
    }
  } else if (!skipCache) {
    const ttl = typeof cacheTtlMs === 'number' ? cacheTtlMs : getDefaultGetTtlMs(path);
    if (ttl > 0) {
      const hit = responseCache.get(cacheKey);
      if (hit && Date.now() < hit.expiresAt) {
        return hit.data as T;
      }
    }
    const existingFlight = inFlightRequests.get(cacheKey);
    if (existingFlight) {
      return existingFlight as Promise<T>;
    }
  }

  const run = (async () => {
    const response = await fetch(url, {
      ...rest,
      method,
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
      if (
        response.status === 401 &&
        !skipAuth &&
        !path.includes('/auth/login') &&
        !path.includes('/auth/demo-switch') &&
        typeof window !== 'undefined'
      ) {
        window.dispatchEvent(new CustomEvent('ittar:auth-invalid'));
      }
      const payload = (parsed && typeof parsed === 'object' ? parsed : {}) as ApiErrorPayload;
      const msg =
        (typeof payload.message === 'string' && payload.message) ||
        (typeof payload.error === 'string' && payload.error) ||
        `HTTP ${response.status}`;
      throw new ApiError(response.status, msg, payload);
    }

    if (method === 'GET' && !skipCache) {
      const ttl = typeof cacheTtlMs === 'number' ? cacheTtlMs : getDefaultGetTtlMs(path);
      if (ttl > 0) {
        responseCache.set(cacheKey, { data: parsed, expiresAt: Date.now() + ttl });
      }
    }

    return parsed as T;
  })();

  if (method === 'GET' && !skipCache) {
    inFlightRequests.set(cacheKey, run);
    try {
      return await run;
    } finally {
      if (inFlightRequests.get(cacheKey) === run) {
        inFlightRequests.delete(cacheKey);
      }
    }
  }

  return run;
}

export async function apiFetchBlob(
  pathOrUrl: string,
  options: { skipAuth?: boolean; signal?: AbortSignal } = {}
): Promise<{ blob: Blob; contentType: string }> {
  const headers = new Headers();
  if (!options.skipAuth) {
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const response = await fetch(resolveApiUrl(pathOrUrl), {
    headers,
    signal: options.signal,
  });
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
  const contentType = response.headers.get('Content-Type') || blob.type || 'application/octet-stream';
  return { blob, contentType };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
}

export async function apiDownloadBlob(
  pathOrUrl: string,
  fallbackFilename: string,
  options: { skipAuth?: boolean } = {}
): Promise<void> {
  const { blob } = await apiFetchBlob(pathOrUrl, options);
  triggerBlobDownload(blob, fallbackFilename);
}
