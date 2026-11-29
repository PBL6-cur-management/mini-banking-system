import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as amqp from 'amqplib';
import { isUUID } from 'class-validator';
import { localDate } from './report.utils';

type Envelope = {
  eventId: string;
  type: string;
  occurredAt: string;
  userId: string;
  requestId: string | null;
  data: Record<string, unknown>;
};
const types = ['transaction.completed', 'transaction.failed', 'account.deposited', 'account.withdrawn'];
function requiredId(value: unknown): boolean {
  return typeof value === 'string' && isUUID(value);
}
function nullableId(value: unknown): boolean {
  return value === null || requiredId(value);
}
function text(value: unknown, max: number, nullable = false): boolean {
  return (nullable && value === null) || (typeof value === 'string' && value.length > 0 && value.length <= max);
}
function accountNumber(value: unknown, nullable = false): boolean {
  return (nullable && value === null) || (typeof value === 'string' && /^\d{10}$/.test(value));
}
export function parseEvent(content: Buffer, routingKey: string): Envelope {
  const e = JSON.parse(content.toString('utf8')) as Envelope;
  if (
    !e ||
    !requiredId(e.eventId) ||
    !requiredId(e.userId) ||
    !types.includes(e.type) ||
    e.type !== routingKey ||
    typeof e.occurredAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(e.occurredAt) ||
    !Number.isFinite(Date.parse(e.occurredAt)) ||
    !(e.requestId === null || typeof e.requestId === 'string') ||
    !e.data ||
    typeof e.data !== 'object'
  )
    throw new Error('Invalid event envelope');
  const d = e.data;
  if (!Number.isSafeInteger(d.amount) || Number(d.amount) <= 0) throw new Error('Invalid amount');
  if (e.type.startsWith('transaction.')) {
    if (
      !requiredId(d.transactionId) ||
      !requiredId(d.fromAccountId) ||
      !accountNumber(d.fromAccountNumber, true) ||
      !nullableId(d.toAccountId) ||
      !nullableId(d.toUserId) ||
      !accountNumber(d.toAccountNumber, true) ||
      !['TRANSFER', 'BILL_PAYMENT'].includes(d.kind as string) ||
      !text(d.billerCode, 10, true) ||
      !text(d.billCode, 20, true) ||
      !text(d.failureReason, 30, true)
    )
      throw new Error('Invalid transaction data');
    if (
      d.kind === 'TRANSFER' &&
      e.type === 'transaction.completed' &&
      (!requiredId(d.toAccountId) ||
        !requiredId(d.toUserId) ||
        !accountNumber(d.toAccountNumber) ||
        !accountNumber(d.fromAccountNumber))
    )
      throw new Error('Completed transfer missing account metadata');
    if (d.kind === 'BILL_PAYMENT' && (!text(d.billerCode, 10) || !text(d.billCode, 20)))
      throw new Error('Missing bill metadata');
    if (e.type === 'transaction.failed' && !text(d.failureReason, 30)) throw new Error('Missing failure reason');
    if (e.type === 'transaction.completed' && d.failureReason !== null)
      throw new Error('Completed event has failure reason');
  } else if (
    !requiredId(d.cashOperationId) ||
    !requiredId(d.accountId) ||
    !accountNumber(d.accountNumber) ||
    !requiredId(d.staffId)
  )
    throw new Error('Invalid cash data');
  return e;
}
@Injectable()
export class ActivityRecorder implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(ActivityRecorder.name);
  private connection?: amqp.ChannelModel;
  private channel?: amqp.Channel;
  private reconnect?: NodeJS.Timeout;
  private stopped = false;
  private ready = false;
  constructor(private readonly db: DataSource) {}
  isUp(): boolean {
    return this.ready && this.connection !== undefined && this.channel !== undefined;
  }
  onModuleInit(): void {
    void this.connect();
  }
  private retry(): void {
    if (!this.stopped && !this.reconnect) {
      this.reconnect = setTimeout(() => {
        this.reconnect = undefined;
        void this.connect();
      }, 5000);
      this.reconnect.unref();
    }
  }
  private async connect(): Promise<void> {
    try {
      const connection = await amqp.connect(process.env.RABBITMQ_URL ?? 'amqp://minibank:minibank_pass@rabbitmq:5672');
      if (this.stopped) {
        await connection.close();
        return;
      }
      this.connection = connection;
      connection.on('error', (error) =>
        this.logger.error({ message: 'RabbitMQ connection error', error: String(error) }),
      );
      connection.on('close', () => {
        this.ready = false;
        this.connection = undefined;
        this.channel = undefined;
        this.retry();
      });
      const channel = await connection.createChannel();
      this.channel = channel;
      channel.on('error', (error) => this.logger.error({ message: 'RabbitMQ channel error', error: String(error) }));
      channel.on('close', () => {
        this.ready = false;
        if (!this.stopped && this.connection === connection) void connection.close().catch(() => undefined);
      });
      await channel.assertExchange('minibank.events', 'topic', { durable: true });
      await channel.assertQueue('report.events', { durable: true });
      await channel.bindQueue('report.events', 'minibank.events', 'transaction.*');
      await channel.bindQueue('report.events', 'minibank.events', 'account.*');
      await channel.prefetch(10);
      await channel.consume(
        'report.events',
        (message) => {
          if (message) void this.receive(channel, message);
        },
        { noAck: false },
      );
      this.ready = true;
      this.logger.log('Report event consumer ready');
    } catch (error) {
      this.logger.error({ message: 'RabbitMQ connect failed', error: String(error) });
      await this.connection?.close().catch(() => undefined);
      this.retry();
    }
  }
  private async receive(channel: amqp.Channel, message: amqp.ConsumeMessage): Promise<void> {
    let event: Envelope;
    try {
      event = parseEvent(message.content, message.fields.routingKey);
    } catch (error) {
      this.logger.error({
        message: 'Discarding invalid event',
        eventId: message.properties.messageId ?? null,
        error: String(error),
      });
      try {
        channel.nack(message, false, false);
      } catch {}
      return;
    }
    const context = {
      eventId: event.eventId,
      requestId: event.requestId,
      transactionId: event.data.transactionId ?? null,
    };
    try {
      const inserted = await this.record(event);
      channel.ack(message);
      this.logger.log({ message: inserted ? 'Activity committed' : 'Duplicate event ignored', ...context });
    } catch (error) {
      this.logger.error({ message: 'Activity transaction failed', ...context, error: String(error) });
      try {
        channel.nack(message, false, true);
      } catch {}
    }
  }
  async record(event: Envelope): Promise<boolean> {
    const d = event.data,
      cash = event.type.startsWith('account.'),
      transfer = d.kind === 'TRANSFER';
    const day = localDate(new Date(event.occurredAt));
    return this.db.transaction(async (manager) => {
      const rows = await manager.query(
        `INSERT INTO activity_records(event_id,kind,status,amount,user_id,account_id,account_number,
        counterparty_user_id,counterparty_account_id,counterparty_account_number,biller_code,bill_code,failure_reason,transaction_id,cash_operation_id,occurred_at,local_date)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) ON CONFLICT DO NOTHING RETURNING id`,
        [
          event.eventId,
          cash ? (event.type === 'account.deposited' ? 'DEPOSIT' : 'WITHDRAWAL') : d.kind,
          event.type === 'transaction.failed' ? 'FAILED' : 'COMPLETED',
          d.amount,
          event.userId,
          cash ? d.accountId : d.fromAccountId,
          cash ? d.accountNumber : d.fromAccountNumber,
          transfer ? d.toUserId : null,
          transfer ? d.toAccountId : null,
          transfer ? d.toAccountNumber : null,
          d.kind === 'BILL_PAYMENT' ? d.billerCode : null,
          d.kind === 'BILL_PAYMENT' ? d.billCode : null,
          cash ? null : d.failureReason,
          cash ? null : d.transactionId,
          cash ? d.cashOperationId : null,
          event.occurredAt,
          day,
        ],
      );
      if (!rows.length) return false;
      await manager.query(
        `INSERT INTO summary_days(local_date,state) VALUES($1,'STALE') ON CONFLICT(local_date) DO UPDATE SET state='STALE'`,
        [day],
      );
      return true;
    });
  }
  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    this.ready = false;
    if (this.reconnect) clearTimeout(this.reconnect);
    await this.channel?.close().catch(() => undefined);
    await this.connection?.close().catch(() => undefined);
  }
}
@Injectable()
export class SummaryJob implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(SummaryJob.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly db: DataSource) {}
  onModuleInit(): void {
    void this.run();
    this.timer = setInterval(() => void this.run(), 15 * 60000);
    this.timer.unref();
  }
  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }
  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const days: { date: string }[] = await this.db.query(
        "SELECT local_date::text AS date FROM summary_days WHERE state='STALE' AND local_date<$1::date ORDER BY local_date",
        [localDate()],
      );
      for (const { date } of days)
        await this.db.transaction(async (manager) => {
          // Lock before reading activities; a concurrent late arrival marks this day STALE after this commit.
          await manager.query("UPDATE summary_days SET state='FRESH',computed_at=now() WHERE local_date=$1::date", [
            date,
          ]);
          await manager.query('DELETE FROM daily_summaries WHERE local_date=$1::date', [date]);
          await manager.query(
            `INSERT INTO daily_summaries(local_date,kind,status,failure_reason,biller_code,tx_count,total_amount)
          SELECT local_date,kind,status,failure_reason,biller_code,COUNT(*),SUM(amount) FROM activity_records WHERE local_date=$1::date
          GROUP BY local_date,kind,status,failure_reason,biller_code`,
            [date],
          );
        });
      if (days.length) this.logger.log({ message: 'Daily summaries refreshed', count: days.length });
    } catch (error) {
      this.logger.error({ message: 'SummaryJob failed', error: String(error) });
    } finally {
      this.running = false;
    }
  }
}
