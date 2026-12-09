import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { BillPaymentSaga } from './bill-payment.saga';
import { Actor } from './domain/actor';
import { TxnKind } from './domain/txn-kind';
import { TransactionRepository } from './transaction.repository';
import { TransferService } from './transfer.service';

export const RECOVERY_INTERVAL_MS = 30_000;
export const STUCK_AFTER_SECONDS = 60;
export { RECOVERY_BATCH } from './transaction.constants';

export interface RecoveryRunResult {
  ranAt: string;
  minAgeSeconds: number;
  scanned: number;
  recoveredIds: string[];
  failedIds: string[];
  skippedBecauseRunning: boolean;
}

@Injectable()
export class RecoveryJob implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RecoveryJob.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly repo: TransactionRepository,
    private readonly transfers: TransferService,
    private readonly bills: BillPaymentSaga,
  ) {}

  // No tick at boot: rows stuck before a restart are already over 60 s old and get picked within one interval.
  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      void this.tick(STUCK_AFTER_SECONDS).catch(error => this.logger.error(`Recovery tick failed: ${String(error)}`));
    }, RECOVERY_INTERVAL_MS);
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(minAgeSeconds = STUCK_AFTER_SECONDS): Promise<RecoveryRunResult> {
    const result: RecoveryRunResult = {
      ranAt: new Date().toISOString(), minAgeSeconds, scanned: 0,
      recoveredIds: [], failedIds: [], skippedBecauseRunning: this.running,
    };
    if (this.running) return result;
    this.running = true;
    try {
      const stuck = await this.repo.findStuck(minAgeSeconds);
      result.scanned = stuck.length;
      for (const t of stuck) {
        try {
          const flow = t.kind === TxnKind.TRANSFER ? this.transfers : this.bills;
          const after = await flow.advance(t, Actor.RECOVERY_JOB, `recovery-${t.id}`);
          if (after.status !== t.status) {
            result.recoveredIds.push(t.id);
            this.logger.log(`Recovered ${t.id}: ${t.status} → ${after.status}`);
          }
        } catch (error) {
          result.failedIds.push(t.id);
          this.logger.error({ message: 'Recovery failed', transactionId: t.id, error: String(error) });
        }
      }
      return result;
    } finally {
      this.running = false;
    }
  }
}
