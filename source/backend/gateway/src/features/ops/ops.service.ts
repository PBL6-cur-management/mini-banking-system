import { performance } from 'node:perf_hooks';
import { Injectable } from '@nestjs/common';
import { config } from '../../config';
import { CircuitBreakerService, SERVICE_KEYS, type ServiceKey } from './circuit-breaker.service';

const HEALTH_TIMEOUT_MS = 2_500;
const QUEUE = 'report.events';
const LABELS: Record<ServiceKey, string> = {
  identity: 'Dịch vụ Định danh (Identity)',
  account: 'Dịch vụ Tài khoản (Account)',
  transaction: 'Dịch vụ Giao dịch & Saga (Transaction)',
  payment: 'Dịch vụ Thanh toán (Payment)',
  report: 'Dịch vụ Báo cáo (Report)',
};

type HealthStatus = 'UP' | 'DOWN';

@Injectable()
export class OpsService {
  constructor(private readonly circuitBreaker: CircuitBreakerService) {}

  async healthMatrix(requestId: string | null) {
    // Diagnostics bypass the breaker and never alter application failure counts or consume its probe.
    const [services, rabbitmq] = await Promise.all([
      Promise.all(SERVICE_KEYS.map((service) => this.checkService(service))),
      this.checkRabbitmq(),
    ]);
    return {
      checkedAt: new Date().toISOString(),
      requestId,
      gateway: { status: 'UP' as const, uptimeSec: Math.floor(process.uptime()) },
      services,
      rabbitmq,
    };
  }

  private async checkService(service: ServiceKey) {
    const url = config.upstream[service];
    const started = performance.now();
    let status: HealthStatus = 'DOWN';
    try {
      const response = await fetch(`${url.replace(/\/+$/, '')}/health`, {
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      });
      status = response.ok ? 'UP' : 'DOWN';
      await response.body?.cancel();
    } catch {
      status = 'DOWN';
    }
    const snapshot = this.circuitBreaker.getSnapshot(service);
    return {
      service,
      label: LABELS[service],
      url,
      status,
      latencyMs: Math.round(performance.now() - started),
      breakerState: snapshot.state,
      consecutiveFailures: snapshot.consecutiveFailures,
      openedAt: snapshot.openedAt,
      nextProbeAt: snapshot.nextProbeAt,
      lastError: snapshot.lastError,
    };
  }

  private async checkRabbitmq() {
    const started = performance.now();
    const result = {
      status: 'DOWN' as HealthStatus,
      queue: QUEUE,
      messages: 0,
      messagesReady: 0,
      messagesUnacknowledged: 0,
      consumers: 0,
      latencyMs: 0,
    };
    try {
      const response = await fetch(`${config.rabbitmqMgmtUrl.replace(/\/+$/, '')}/api/queues/%2F/${QUEUE}`, {
        headers: { authorization: `Basic ${Buffer.from(`${config.rabbitmqUser}:${config.rabbitmqPass}`).toString('base64')}` },
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      });
      if (!response.ok) {
        await response.body?.cancel();
        return result;
      }
      const queue = await response.json() as Record<string, unknown>;
      const count = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
      result.messages = count(queue.messages);
      result.messagesReady = count(queue.messages_ready);
      result.messagesUnacknowledged = count(queue.messages_unacknowledged);
      result.consumers = count(queue.consumers);
      result.status = 'UP';
    } catch {
      // Management may be disabled or temporarily unavailable; diagnostics still return a complete matrix.
    } finally {
      result.latencyMs = Math.round(performance.now() - started);
    }
    return result;
  }
}
