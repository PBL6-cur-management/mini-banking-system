export type OpsService = 'identity' | 'account' | 'transaction' | 'payment' | 'report';
export interface ServiceHealthItem {
 service: OpsService; label: string; url: string; status: 'UP' | 'DOWN'; latencyMs: number;
 breakerState: 'CLOSED' | 'OPEN' | 'HALF_OPEN'; consecutiveFailures: number;
 openedAt: string | null; nextProbeAt: string | null; lastError: string | null;
}
export interface RabbitQueueHealth { status: 'UP' | 'DOWN'; queue: string; messages: number; messagesReady: number; messagesUnacknowledged: number; consumers: number; latencyMs: number }
export interface HealthMatrixResponse { checkedAt: string; requestId: string | null; gateway: { status: 'UP'; uptimeSec: number }; services: ServiceHealthItem[]; rabbitmq: RabbitQueueHealth }
export interface SagaHistoryStep { id: string; fromStatus: string | null; toStatus: string; actor: string; note: string | null; createdAt: string }
export interface SagaMonitorItem {
 id: string; kind: 'TRANSFER' | 'BILL_PAYMENT'; status: string; amount: number; fromAccountId: string; toAccountId: string | null;
 billerCode: string | null; billReference: string | null; holdId: string | null; paymentId: string | null; failureReason: string | null;
 createdAt: string; updatedAt: string; durationMs: number; steps: SagaHistoryStep[];
}
export interface SagaMonitorResponse { items: SagaMonitorItem[]; summary: { total: number; completed: number; failed: number; inProgress: number } }
export interface RecoveryRunResponse { ranAt: string; minAgeSeconds: number; scanned: number; recoveredIds: string[]; failedIds: string[]; skippedBecauseRunning: boolean }
