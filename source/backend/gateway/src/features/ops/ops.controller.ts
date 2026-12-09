import { Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../../common/api-error';
import { Role } from '../../common/auth/authenticated-user';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { getRequestUser } from '../../common/auth/request-user';
import { ErrorCode } from '../../common/error-codes';
import { REQUEST_ID_HEADER } from '../../common/request-id.middleware';
import { CircuitBreakerService, SERVICE_KEYS, type ServiceKey } from './circuit-breaker.service';
import { OpsService } from './ops.service';

@Controller('ops')
@UseGuards(JwtAuthGuard)
export class OpsController {
  constructor(private readonly ops: OpsService, private readonly circuitBreaker: CircuitBreakerService) {}

  @Get('health-matrix')
  healthMatrix(@Req() req: Request) {
    this.requireStaff(req);
    return this.ops.healthMatrix(req.header(REQUEST_ID_HEADER) ?? null);
  }

  @Post('circuit-breaker/:service/reset')
  @HttpCode(HttpStatus.OK)
  reset(@Req() req: Request, @Param('service') service: string) {
    this.requireStaff(req);
    if (!SERVICE_KEYS.some((key) => key === service)) {
      throw new ApiError(HttpStatus.BAD_REQUEST, { code: ErrorCode.VALIDATION_ERROR, message: 'Invalid service' });
    }
    this.circuitBreaker.reset(service as ServiceKey);
    return { service, breakerState: 'CLOSED' as const, resetAt: new Date().toISOString() };
  }

  private requireStaff(req: Request): void {
    if (getRequestUser(req)?.role !== Role.STAFF) {
      throw new ApiError(HttpStatus.FORBIDDEN, { code: ErrorCode.FORBIDDEN, message: 'Staff only' });
    }
  }
}
