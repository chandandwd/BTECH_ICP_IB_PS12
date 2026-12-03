export class ApiRequestError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryToken;
}

export function registerUnauthorizedHandler(cb: () => void): void {
  onUnauthorizedCallback = cb;
}

async function parseJsonSafe(res: Response) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const { skipAuthRefresh, headers, body, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const reqHeaders = new Headers(headers);
  reqHeaders.set('X-Requested-With', 'PropSlice');
  if (!isFormData && body && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    reqHeaders.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(`/api/v1${path}`, {
    ...rest,
    body,
    headers: reqHeaders,
    credentials: 'include',
  });

  if (res.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/')) {
    // Attempt silent token refresh using httpOnly cookie
    const refreshRes = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'X-Requested-With': 'PropSlice' },
      credentials: 'include',
    });
    if (refreshRes.ok) {
      const refreshJson = await parseJsonSafe(refreshRes);
      if (refreshJson?.success && refreshJson?.data?.accessToken) {
        inMemoryToken = refreshJson.data.accessToken;
        reqHeaders.set('Authorization', `Bearer ${inMemoryToken}`);
        const retryRes = await fetch(`/api/v1${path}`, {
          ...rest,
          body,
          headers: reqHeaders,
          credentials: 'include',
        });
        const retryJson = await parseJsonSafe(retryRes);
        if (!retryRes.ok || !retryJson?.success) {
          throw new ApiRequestError(
            retryRes.status,
            retryJson?.error?.code || 'REQUEST_FAILED',
            retryJson?.error?.message || 'Request failed',
            retryJson?.error?.details
          );
        }
        return retryJson.data as T;
      }
    }
    inMemoryToken = null;
    if (onUnauthorizedCallback) onUnauthorizedCallback();
  }

  const json = await parseJsonSafe(res);
  if (!res.ok || !json?.success) {
    throw new ApiRequestError(
      res.status,
      json?.error?.code || 'REQUEST_FAILED',
      json?.error?.message || `Request failed with status ${res.status}`,
      json?.error?.details
    );
  }

  return json.data as T;
}

export async function uploadFile(file: File): Promise<{ url: string; publicId: string; name: string }> {
  const form = new FormData();
  form.append('file', file);
  return apiRequest('/upload', { method: 'POST', body: form });
}
