import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { ActivityRecorder } from '../reports/activity-recorder';

type CheckState = 'up' | 'down';

interface HealthReport {
  status: 'ok' | 'error';
  checks: { db: CheckState; mq: CheckState };
}

@Controller('health')
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly recorder: ActivityRecorder,
  ) {}

  @Get()
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthReport> {
    const db: CheckState = await this.dataSource.query('SELECT 1').then(
      () => 'up',
      () => 'down',
    );
    const mq: CheckState = this.recorder.isUp() ? 'up' : 'down';
    if (db === 'down' || mq === 'down') {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return { status: db === 'up' && mq === 'up' ? 'ok' : 'error', checks: { db, mq } };
  }
}
