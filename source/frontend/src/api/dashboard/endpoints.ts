import { api } from '../client';
import type { DashboardDto } from './types';

export const dashboardApi = { get: () => api.get<DashboardDto>('/dashboard') };
