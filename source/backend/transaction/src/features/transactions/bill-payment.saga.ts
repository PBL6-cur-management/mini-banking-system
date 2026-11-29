import { Injectable, Logger } from '@nestjs/common';
import { AccountClient } from '../../modules/clients/account.client';
import { HOLD_NOT_ACTIVE } from '../../modules/clients/account.types';
import { CallOutcome } from '../../modules/clients/internal-http';
import { PaymentClient } from '../../modules/clients/payment.client';
import { EventPublisher } from '../../modules/messaging/event-publisher';
import { Actor } from './domain/actor';
import { FailureReason, HOLD_FAILURES, PAYMENT_FAILURES, isFailureReason } from './domain/failure-reason';
import { TransactionRow } from './domain/transaction-row';
import { TxnStatus, isFinal } from './domain/txn-status';
import { REQUEST_PATH_BUDGET_MS } from './transaction.constants';
import { TransactionRepository, TransitionOptions } from './transaction.repository';

type Step = (t: TransactionRow, actor: Actor, requestId: string | null) => Promise<TransactionRow | null>;

@Injectable()
export class BillPaymentSaga {
  private readonly logger = new Logger(BillPaymentSaga.name);

  constructor(
    private readonly repo: TransactionRepository,
    private readonly account: AccountClient,
    private readonly payment: PaymentClient,
    private readonly events: EventPublisher,
  ) {}

  /** Runs steps until the state stops changing, a final state is reached, or the request budget is spent. */
  async advance(t: TransactionRow, actor: Actor, requestId: string | null): Promise<TransactionRow> {
    const startedAt = Date.now();
    let current = t;
    while (!isFinal(current.status)) {
      if (actor === Actor.REQUEST && Date.now() - startedAt > REQUEST_PATH_BUDGET_MS) break;
      const next = await this.stepFor(current.status, actor)(current, actor, requestId);
      if (!next) break;
      current = next;
      if (isFinal(current.status)) await this.events.publishTransaction(current, requestId);
    }
    return current;
  }

  // On the request path PENDING and FUNDS_HELD mean "do the next step"; to the job they mean "the request died here, finish safely".
  private stepFor(status: TxnStatus, actor: Actor): Step {
    switch (status) {
      case TxnStatus.PENDING: return actor === Actor.REQUEST ? this.hold : this.cancelPending;
      case TxnStatus.FUNDS_HELD: return actor === Actor.REQUEST ? this.pay : this.resolve;
      case TxnStatus.PAYMENT_CONFIRMED: return this.capture;
      case TxnStatus.COMPENSATING: return this.compensate;
      default: return async () => null;
    }
  }

  private hold: Step = async (t, actor, requestId) => {
    const o = await this.account.createHold({
      transactionId: t.id, accountId: t.from_account_id, ownerId: t.user_id, amount: t.amount,
      description: `${t.biller_code} ${t.bill_code}`,
    }, requestId);
    if (o.kind === 'ok') {
      // Account answers 200 for an existing hold: RELEASED means the job already cancelled this transaction.
      if (o.body.status === 'RELEASED') return this.move(t, TxnStatus.FAILED, actor, { failureReason: FailureReason.TIMEOUT_CANCELLED });
      return this.move(t, TxnStatus.FUNDS_HELD, actor, { patch: { fromAccountNumber: o.body.accountNumber ?? undefined } });
    }
    if (o.kind === 'rejected' && HOLD_FAILURES.has(o.code)) {
      return this.move(t, TxnStatus.FAILED, actor, { failureReason: o.code as FailureReason, note: o.code });
    }
    return this.stay(t, 'hold', o);
  };

  private cancelPending: Step = async (t, actor, requestId) => {
    const o = await this.account.release(t.id, requestId); // no hold yet → Account stores a blocking record
    if (o.kind !== 'ok') return this.stay(t, 'release', o);
    return this.move(t, TxnStatus.FAILED, actor, { failureReason: FailureReason.TIMEOUT_CANCELLED, note: 'timeout' });
  };

  private pay: Step = async (t, actor, requestId) => {
    const o = await this.payment.pay({ transactionId: t.id, billerCode: t.biller_code!, billCode: t.bill_code!, amount: t.amount }, requestId);
    switch (o.kind) {
      case 'ok': return this.move(t, TxnStatus.PAYMENT_CONFIRMED, actor, {});
      case 'unreachable': return this.toCompensating(t, actor, FailureReason.PAYMENT_UNAVAILABLE);
      case 'rejected':
        if (PAYMENT_FAILURES.has(o.code)) return this.toCompensating(t, actor, o.code as FailureReason);
        this.logger.error({ message: 'Unexpected Payment response; compensating', transactionId: t.id, requestId, status: o.status, code: o.code });
        return this.toCompensating(t, actor, FailureReason.PAYMENT_UNAVAILABLE);
      default: return this.stay(t, 'pay', o); // timeout / 5xx: stays FUNDS_HELD, the job resolves
    }
  };

  private resolve: Step = async (t, actor, requestId) => {
    const o = await this.payment.resolve(t.id, requestId);
    if (o.kind !== 'ok') return this.stay(t, 'resolve', o);
    switch (o.body.status) {
      case 'SUCCEEDED': return this.move(t, TxnStatus.PAYMENT_CONFIRMED, actor, { note: 'resolved' });
      case 'DECLINED': return this.toCompensating(t, actor, o.body.reason ?? FailureReason.PAYMENT_DECLINED);
      case 'CANCELLED': return this.toCompensating(t, actor, FailureReason.TIMEOUT_CANCELLED);
    }
  };

  private capture: Step = async (t, actor, requestId) => {
    const o = await this.account.capture(t.id, requestId);
    if (o.kind !== 'ok') return this.stay(t, 'capture', o);
    return this.move(t, TxnStatus.COMPLETED, actor, {});
  };

  private compensate: Step = async (t, actor, requestId) => {
    const o = await this.account.release(t.id, requestId);
    if (o.kind !== 'ok') return this.stay(t, 'release', o);
    const reason = await this.repo.compensationReason(t.id);
    return this.move(t, TxnStatus.FAILED, actor, {
      failureReason: reason && isFailureReason(reason) ? reason : FailureReason.PAYMENT_UNAVAILABLE,
    });
  };

  private toCompensating(t: TransactionRow, actor: Actor, reason: FailureReason): Promise<TransactionRow | null> {
    return this.move(t, TxnStatus.COMPENSATING, actor, { note: reason });
  }

  /** null = lost the race; the caller stops and the winner carries on. */
  private move(t: TransactionRow, to: TxnStatus, actor: Actor, o: Omit<TransitionOptions, 'actor'>): Promise<TransactionRow | null> {
    return this.repo.transition(t.id, t.status, to, { ...o, actor });
  }

  private stay(t: TransactionRow, step: string, o: CallOutcome<unknown>): null {
    const detail = o.kind === 'rejected' ? `${o.status} ${o.code}` : o.kind === 'ok' ? 'ok' : `${o.kind} ${o.cause}`;
    const log = o.kind === 'rejected' && o.code === HOLD_NOT_ACTIVE ? this.logger.error : this.logger.warn;
    log.call(this.logger, `Bill payment ${t.id}: ${step} → ${detail}; left ${t.status}`);
    return null;
  }
}
