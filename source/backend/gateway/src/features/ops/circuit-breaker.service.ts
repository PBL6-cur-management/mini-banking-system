import { Injectable } from '@nestjs/common';
import { config } from '../../config';

export const SERVICE_KEYS = ['identity', 'account', 'transaction', 'payment', 'report'] as const;
export type ServiceKey = (typeof SERVICE_KEYS)[number];
export type BreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export const FAILURE_THRESHOLD = 5;
export const OPEN_COOLDOWN_MS = 10_000;

export interface BreakerSnapshot {
  state: BreakerState;
  consecutiveFailures: number;
  openedAt: string | null;
  nextProbeAt: string | null;
  lastError: string | null;
}

interface Breaker {
  state: BreakerState;
  consecutiveFailures: number;
  openedAt: number | null;
  lastError: string | null;
  probeInFlight: boolean;
}

function closedBreaker(): Breaker {
  return { state: 'CLOSED', consecutiveFailures: 0, openedAt: null, lastError: null, probeInFlight: false };
}

@Injectable()
export class CircuitBreakerService {
  private readonly breakers = new Map<ServiceKey, Breaker>(SERVICE_KEYS.map((key) => [key, closedBreaker()]));
  private readonly targets = new Map<string, ServiceKey>(
    SERVICE_KEYS.map((key) => [this.normalizeTarget(config.upstream[key]), key]),
  );

  canRequest(serviceKey: ServiceKey): boolean {
    const breaker = this.breakers.get(serviceKey)!;
    if (breaker.state === 'CLOSED') return true;
    if (breaker.state === 'OPEN') {
      if (Date.now() - breaker.openedAt! < OPEN_COOLDOWN_MS) return false;
      breaker.state = 'HALF_OPEN';
    }
    if (breaker.probeInFlight) return false;
    breaker.probeInFlight = true;
    return true;
  }

  recordSuccess(serviceKey: ServiceKey): void {
    // Late responses from requests admitted before opening must not bypass the cooldown.
    if (this.breakers.get(serviceKey)!.state === 'OPEN') return;
    this.reset(serviceKey);
  }

  recordFailure(serviceKey: ServiceKey, reason: string): void {
    const breaker = this.breakers.get(serviceKey)!;
    // In-flight failures must not extend an already active cooldown.
    if (breaker.state === 'OPEN') return;
    breaker.consecutiveFailures += 1;
    breaker.lastError = reason;
    if (breaker.state === 'HALF_OPEN' || breaker.consecutiveFailures >= FAILURE_THRESHOLD) {
      breaker.state = 'OPEN';
      breaker.openedAt = Date.now();
      breaker.probeInFlight = false;
    }
  }

  reset(serviceKey: ServiceKey): void {
    this.breakers.set(serviceKey, closedBreaker());
  }

  getSnapshot(serviceKey: ServiceKey): BreakerSnapshot {
    const breaker = this.breakers.get(serviceKey)!;
    return {
      state: breaker.state,
      consecutiveFailures: breaker.consecutiveFailures,
      openedAt: breaker.openedAt === null ? null : new Date(breaker.openedAt).toISOString(),
      nextProbeAt: breaker.state === 'OPEN' ? new Date(breaker.openedAt! + OPEN_COOLDOWN_MS).toISOString() : null,
      lastError: breaker.lastError,
    };
  }

  serviceKeyForTarget(targetUrl: string): ServiceKey | null {
    return this.targets.get(this.normalizeTarget(targetUrl)) ?? null;
  }

  private normalizeTarget(targetUrl: string): string {
    return new URL(targetUrl).href.replace(/\/+$/, '');
  }
}
