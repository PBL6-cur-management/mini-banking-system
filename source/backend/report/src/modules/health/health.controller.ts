import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DataSource } from 'typeorm';

type CheckState = 'up' | 'down';

interface HealthReport {
  status: 'ok' | 'error';
  checks: { db: CheckState };
}

@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthReport> {
    const db: CheckState = await this.dataSource.query('SELECT 1').then(
      () => 'up',
      () => 'down',
    );
    if (db === 'down') {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return { status: db === 'up' ? 'ok' : 'error', checks: { db } };
  }
}
