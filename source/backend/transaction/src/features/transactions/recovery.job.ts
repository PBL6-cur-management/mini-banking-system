import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { BillPaymentSaga } from './bill-payment.saga';
import { Actor } from './domain/actor';
import { TxnKind } from './domain/txn-kind';
import { TransactionRepository } from './transaction.repository';
import { TransferService } from './transfer.service';

export const RECOVERY_INTERVAL_MS = 30_000;
export const STUCK_AFTER_SECONDS = 60;
export const RECOVERY_BATCH = 50;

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
    this.timer = setInterval(() => void this.tick(), RECOVERY_INTERVAL_MS);
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const stuck = await this.repo.findStuck(STUCK_AFTER_SECONDS, RECOVERY_BATCH);
      for (const t of stuck) {
        try {
          const flow = t.kind === TxnKind.TRANSFER ? this.transfers : this.bills;
          const after = await flow.advance(t, Actor.RECOVERY_JOB, null);
          if (after.status !== t.status) this.logger.log(`Recovered ${t.id}: ${t.status} → ${after.status}`);
        } catch (error) {
          this.logger.error({ message: 'Recovery failed', transactionId: t.id, error: String(error) });
        }
      }
    } catch (error) {
      this.logger.error(`Recovery tick failed: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }
}
