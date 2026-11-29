import { randomUUID } from 'node:crypto';
import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Connection, ConfirmChannel, connect } from 'amqplib';
import { config } from '../../config';
import { TransactionRow } from '../../features/transactions/domain/transaction-row';
import { TxnStatus } from '../../features/transactions/domain/txn-status';
import { EVENTS_EXCHANGE, EventEnvelope, EventType, TransactionEventData } from './event-envelope';

@Injectable()
export class EventPublisher implements OnApplicationShutdown {
  private readonly logger = new Logger(EventPublisher.name);
  private connection: Connection | null = null;
  private channel: Promise<ConfirmChannel> | null = null;

  async publish<T>(type: EventType, userId: string, requestId: string | null, data: T, occurredAt = new Date()): Promise<void> {
    const envelope: EventEnvelope<T> = { eventId: randomUUID(), type, occurredAt: occurredAt.toISOString(), userId, requestId, data };
    try {
      const channel = await this.getChannel();
      channel.publish(EVENTS_EXCHANGE, type, Buffer.from(JSON.stringify(envelope)),
        { persistent: true, contentType: 'application/json', messageId: envelope.eventId });
      await channel.waitForConfirms();
    } catch (error) {
      this.logger.error(`Event ${type} ${envelope.eventId} not published: ${String(error)}`);
      this.reset();
    }
  }

  /** Only call with a row in a final state: anything but COMPLETED is published as a failure. */
  publishTransaction(t: TransactionRow, requestId: string | null): Promise<void> {
    const type = t.status === TxnStatus.COMPLETED ? EventType.TRANSACTION_COMPLETED : EventType.TRANSACTION_FAILED;
    return this.publish<TransactionEventData>(type, t.user_id, requestId, {
      transactionId: t.id, kind: t.kind, amount: t.amount,
      fromAccountId: t.from_account_id, fromAccountNumber: t.from_account_number,
      toAccountId: t.to_account_id, toAccountNumber: t.to_account_number, toUserId: t.to_user_id,
      billerCode: t.biller_code, billCode: t.bill_code, failureReason: t.failure_reason,
    }, t.completed_at ?? new Date());
  }

  async isUp(): Promise<boolean> {
    return this.getChannel().then(() => true, () => { this.reset(); return false; });
  }

  private getChannel(): Promise<ConfirmChannel> {
    this.channel ??= connect(config.rabbitmqUrl).then(async (connection) => {
      this.connection = connection;
      connection.on('error', () => this.reset());
      connection.on('close', () => this.reset());
      const channel = await connection.createConfirmChannel();
      channel.on('error', () => this.reset());
      channel.on('close', () => this.reset());
      return channel;
    });
    return this.channel;
  }

  private reset(): void { this.channel = null; this.connection = null; }

  async onApplicationShutdown(): Promise<void> {
    try { await this.connection?.close(); }
    catch (error) { this.logger.warn(`Broker shutdown: ${String(error)}`); }
  }
}
