import { Injectable, Logger } from '@nestjs/common';
import { EventPublisher } from '../../modules/messaging/event-publisher';
import { AccountClient } from '../../modules/clients/account.client';
import { Actor } from './domain/actor';
import { FailureReason, TRANSFER_FAILURES } from './domain/failure-reason';
import { TransactionRow } from './domain/transaction-row';
import { TxnStatus } from './domain/txn-status';
import { TransactionRepository } from './transaction.repository';

@Injectable()
export class TransferService {
  private readonly logger = new Logger(TransferService.name);

  constructor(
    private readonly repo: TransactionRepository,
    private readonly account: AccountClient,
    private readonly events: EventPublisher,
  ) {}

  /** PENDING → COMPLETED | FAILED, or unchanged when Account's answer is unknown. Same call for both actors. */
  async advance(t: TransactionRow, actor: Actor, requestId: string | null): Promise<TransactionRow> {
    if (t.status !== TxnStatus.PENDING) return t;
    const outcome = await this.account.transfer(
      {
        transactionId: t.id,
        fromAccountId: t.from_account_id,
        ownerId: t.user_id,
        toAccountNumber: t.to_account_number!,
        amount: t.amount,
        description: t.description,
      },
      requestId,
    );

    let next: TransactionRow | null;
    switch (outcome.kind) {
      case 'ok': {
        const r = outcome.body;
        next = await this.repo.transition(t.id, TxnStatus.PENDING, TxnStatus.COMPLETED, {
          actor,
          patch: { fromAccountNumber: r.fromAccountNumber, toAccountId: r.toAccountId, toUserId: r.toOwnerId, toMaskedName: r.toMaskedName },
        });
        break;
      }
      case 'rejected':
        if (!TRANSFER_FAILURES.has(outcome.code)) {
          this.logger.error({ message: 'Unexpected Account response; left PENDING', transactionId: t.id, requestId, status: outcome.status, code: outcome.code });
          return t;
        }
        next = await this.repo.transition(t.id, TxnStatus.PENDING, TxnStatus.FAILED, {
          actor,
          failureReason: outcome.code as FailureReason,
          note: outcome.code,
        });
        break;
      default:
        this.logger.warn({ message: 'Account call failed; left PENDING for recovery', transactionId: t.id, requestId, outcome: outcome.kind, cause: outcome.cause });
        return t;
    }
    if (!next) return (await this.repo.findById(t.id)) ?? t;
    await this.events.publishTransaction(next, requestId);
    return next;
  }
}
