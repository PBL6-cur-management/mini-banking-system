import { Injectable } from '@nestjs/common';
import { UPSTREAM_TIMEOUT_MS } from '../proxy/route-table';

export class UpstreamError extends Error {
  constructor(readonly status: number | null, message: string) {
    super(message);
  }
}

@Injectable()
export class UpstreamClient {
  async getJson<T>(url: string, headers: Record<string, string>): Promise<T> {
    let res: Response;
    try {
      res = await fetch(url, { headers, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
    } catch (error) {
      throw new UpstreamError(null, `${url}: ${(error as Error).name}`);
    }
    if (!res.ok) throw new UpstreamError(res.status, `${url}: HTTP ${res.status}`);
    return (await res.json()) as T;
  }
}
