import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../../common/api-error';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { userHeaders } from '../../common/auth/user-headers';
import { ErrorCode } from '../../common/error-codes';
import { REQUEST_ID_HEADER } from '../../common/request-id.middleware';
import { config } from '../../config';
import { type DashboardDto, DegradedPart, type MonthSummary } from './dashboard.types';
import { UpstreamClient } from './upstream-client';

export const RECENT_TRANSACTIONS_COUNT = 5;

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(private readonly upstream: UpstreamClient) {}

  async build(user: AuthenticatedUser, requestId: string): Promise<DashboardDto> {
    const headers = { ...userHeaders(user), [REQUEST_ID_HEADER]: requestId };
    const { account, transaction, report } = config.upstream;
    const [accounts, recent, month] = await Promise.allSettled([
      this.upstream.getJson<unknown[]>(`${account}/accounts`, headers),
      this.upstream.getJson<{ items: unknown[] }>(`${transaction}/transactions?pageSize=${RECENT_TRANSACTIONS_COUNT}`, headers),
      this.upstream.getJson<MonthSummary>(`${report}/reports/monthly`, headers),
    ]);

    if (accounts.status === 'rejected') {
      this.logger.warn(String(accounts.reason));
      throw new ApiError(HttpStatus.SERVICE_UNAVAILABLE, {
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Account service unavailable',
        requestId,
      });
    }
    const degraded: DegradedPart[] = [];
    if (recent.status === 'rejected') degraded.push(DegradedPart.TRANSACTION);
    if (month.status === 'rejected') degraded.push(DegradedPart.REPORT);

    return {
      accounts: accounts.value,
      recentTransactions: recent.status === 'fulfilled' ? recent.value.items : null,
      monthSummary: month.status === 'fulfilled' ? pickSummary(month.value) : null,
      degraded,
    };
  }
}

function pickSummary(report: MonthSummary): MonthSummary {
  return { month: report.month, totalIn: report.totalIn, totalOut: report.totalOut, dataAsOf: report.dataAsOf };
}
