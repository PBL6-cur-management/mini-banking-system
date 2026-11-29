import { randomUUID } from 'node:crypto';
import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Connection, ConfirmChannel, connect } from 'amqplib';
import { config } from '../../config';
import { CashOperationType } from '../../domain/enums/cash-operation-type.enum';
import { CashEventData, EVENTS_EXCHANGE, EventEnvelope, EventType } from './event-envelope';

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

  publishCash(type: CashOperationType, operation: Omit<CashEventData, 'cashOperationId'> & { id: string }, ownerId: string, requestId: string | null, occurredAt = new Date()): Promise<void> {
    const eventType = type === CashOperationType.DEPOSIT ? EventType.ACCOUNT_DEPOSITED : EventType.ACCOUNT_WITHDRAWN;
    return this.publish<CashEventData>(eventType, ownerId, requestId, {
      cashOperationId: operation.id, accountId: operation.accountId, accountNumber: operation.accountNumber,
      amount: operation.amount, staffId: operation.staffId,
    }, occurredAt);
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
