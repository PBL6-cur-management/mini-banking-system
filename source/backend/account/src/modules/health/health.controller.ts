import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { EventPublisher } from '../messaging/event-publisher';

const MQ_CHECK_TIMEOUT_MS = 2000;

type CheckState = 'up' | 'down';

interface HealthReport {
  status: 'ok' | 'error';
  checks: { db: CheckState; mq: CheckState };
}

@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource, private readonly events: EventPublisher) {}

  @Get()
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthReport> {
    const [db, mq] = await Promise.all([
      this.dataSource.query('SELECT 1').then((): CheckState => 'up', (): CheckState => 'down'),
      withTimeout(this.events.isUp(), MQ_CHECK_TIMEOUT_MS, false).then((up): CheckState => up ? 'up' : 'down'),
    ]);
    const healthy = db === 'up' && mq === 'up';
    if (!healthy) {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return { status: healthy ? 'ok' : 'error', checks: { db, mq } };
  }
}

function withTimeout<T>(promise: Promise<T>, milliseconds: number, fallback: T): Promise<T> {
  return Promise.race([promise, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), milliseconds))]);
}
