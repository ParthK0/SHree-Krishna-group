import { API_BASE_URL, supabase } from './supabase';

export interface ApiResult<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
  };
  raw?: Record<string, unknown>;
}

/**
 * Resolves the API root. When VITE_API_URL is omitted on Vercel,
 * requests go to same-origin `/api/*` (handled by vercel.json rewrite).
 */
export function resolveApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${cleanPath}` : cleanPath;
}

export async function getAuthHeader(): Promise<Record<string, string>> {
  if (!supabase) return {};
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResult<T>> {
  try {
    const authHeader = await getAuthHeader();
    const headers: Record<string, string> = {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...authHeader,
      ...(options.headers as Record<string, string> | undefined),
    };

    const res = await fetch(resolveApiUrl(path), {
      ...options,
      headers,
    });

    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;

    if (!res.ok) {
      const errObj = json?.error as { message?: string } | undefined;
      return {
        ok: false,
        status: res.status,
        message:
          (typeof json?.message === 'string' && json.message) ||
          errObj?.message ||
          `Request failed (${res.status})`,
        raw: json || undefined,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: (json?.data ?? json) as T,
      message: typeof json?.message === 'string' ? json.message : undefined,
      pagination: json?.pagination as ApiResult['pagination'],
      raw: json || undefined,
    };
  } catch (err) {
    console.warn(`[apiRequest ${path}] network error:`, err);
    return {
      ok: false,
      status: 0,
      message: 'Network error communicating with server. Please try again.',
    };
  }
}

export const apiGet = <T = unknown>(path: string) => apiRequest<T>(path, { method: 'GET' });

export const apiPost = <T = unknown>(path: string, body: unknown) =>
  apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });

export const apiPatch = <T = unknown>(path: string, body: unknown) =>
  apiRequest<T>(path, { method: 'PATCH', body: JSON.stringify(body) });

export const apiPut = <T = unknown>(path: string, body: unknown) =>
  apiRequest<T>(path, { method: 'PUT', body: JSON.stringify(body) });

export const apiDelete = <T = unknown>(path: string) => apiRequest<T>(path, { method: 'DELETE' });

export async function apiDownloadFile(
  path: string,
  fallbackFilename: string
): Promise<{ ok: boolean; message?: string }> {
  try {
    const authHeader = await getAuthHeader();
    const res = await fetch(resolveApiUrl(path), {
      method: 'GET',
      headers: authHeader,
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => null)) as { message?: string } | null;
      return { ok: false, message: json?.message || `Download failed (${res.status})` };
    }
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match?.[1] || fallbackFilename;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { ok: true };
  } catch {
    return { ok: false, message: 'Network error downloading document.' };
  }
}

