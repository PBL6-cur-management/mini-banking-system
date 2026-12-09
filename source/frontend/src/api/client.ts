import { session } from '../auth/session';
import type { ApiErrorBody } from './types';

const DEFAULT_API_URL = 'http://localhost:3000';
export const API_BASE = `${import.meta.env.VITE_API_URL ?? DEFAULT_API_URL}/api`;
const REPLAYED_HEADER = 'Idempotent-Replayed';
const REQUEST_ID_HEADER = 'x-request-id';
const FALLBACK_ERROR_CODE = 'SERVICE_UNAVAILABLE';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message);
  }

  get code(): string {
    return this.body.code;
  }
}

export class NetworkError extends Error {}

type Query = Record<string, string | number | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  headers?: Record<string, string>;
  /** false for login/register/refresh: no token, no refresh-on-401 */
  auth?: boolean;
}

export interface ApiResponse<T> {
  status: number;
  data: T;
  replayed: boolean;
  requestId?: string | null;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
  const auth = options.auth ?? true;
  let res = await send(path, options, auth);
  if (res.status === 401 && auth && (await session.refreshOnce())) {
    res = await send(path, options, auth);
  }
  if (!res.ok) throw new ApiRequestError(res.status, await readError(res));
  const data = res.status === 204 ? (undefined as T) : ((await res.json()) as T);
  return { status: res.status, data, replayed: res.headers.get(REPLAYED_HEADER) === 'true', requestId: res.headers.get(REQUEST_ID_HEADER) };
}

/** Fetch through the authenticated client so exports can refresh an expired session too. */
export async function downloadFile(path: string, query: Query, fallbackName: string): Promise<void> {
  const options = { query };
  let res = await send(path, options, true);
  if (res.status === 401 && (await session.refreshOnce())) res = await send(path, options, true);
  if (!res.ok) throw new ApiRequestError(res.status, await readError(res));
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const filename = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.replace(/[\\/]/g, '_');
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

async function readError(res: Response): Promise<ApiErrorBody> {
  try {
    return (await res.json()) as ApiErrorBody;
  } catch {
    return { code: FALLBACK_ERROR_CODE, message: res.statusText, requestId: res.headers.get(REQUEST_ID_HEADER) };
  }
}

function toQueryString(query?: Query): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

async function send(path: string, o: RequestOptions, auth: boolean): Promise<Response> {
  const headers: Record<string, string> = { ...o.headers };
  if (o.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = auth ? session.getAccessToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(`${API_BASE}${path}${toQueryString(o.query)}`, {
      method: o.method ?? 'GET',
      headers,
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
    });
  } catch {
    throw new NetworkError('Network unreachable');
  }
}

export const api = {
  get: <T>(path: string, query?: Query) => apiRequest<T>(path, { query }).then((r) => r.data),
  post: <T>(path: string, body?: unknown, o?: RequestOptions) =>
    apiRequest<T>(path, { ...o, method: 'POST', body }).then((r) => r.data),
  patch: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PATCH', body }).then((r) => r.data),
  delete: (path: string) => apiRequest<void>(path, { method: 'DELETE' }).then(() => undefined),
};
