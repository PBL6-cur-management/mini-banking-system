import type { ApiErrorBody, GatewayHealth } from './types';

const API_BASE = `${import.meta.env.VITE_API_URL}/api`;

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) {
    throw new ApiRequestError(res.status, (await res.json()) as ApiErrorBody);
  }
  return (await res.json()) as T;
}

export const getHealth = () => request<GatewayHealth>('/health');
