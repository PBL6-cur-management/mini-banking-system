import { api, apiRequest } from '../client';
import type { HealthMatrixResponse, OpsService, RecoveryRunResponse, SagaMonitorResponse } from './types';
export const getHealthMatrix = async () => {
 const response = await apiRequest<HealthMatrixResponse>('/ops/health-matrix');
 return { ...response.data, requestId: response.requestId ?? response.data.requestId };
};
export const resetCircuitBreaker = (service: OpsService) => api.post<{ service: string; breakerState: 'CLOSED'; resetAt: string }>(`/ops/circuit-breaker/${service}/reset`);
export const getOpsSagas = (params: { limit?: number; kind?: 'TRANSFER' | 'BILL_PAYMENT' } = {}) => api.get<SagaMonitorResponse>('/transactions/ops/sagas', { limit: 25, ...params });
export const runRecoveryJob = (minAgeSeconds = 5) => api.post<RecoveryRunResponse>('/transactions/ops/recovery/run', { minAgeSeconds });
