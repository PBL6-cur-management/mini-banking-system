import { Controller, Get, HttpStatus, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../../common/api-error';
import { Role } from '../../common/auth/authenticated-user';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { getRequestUser } from '../../common/auth/request-user';
import { ErrorCode } from '../../common/error-codes';
import { REQUEST_ID_HEADER } from '../../common/request-id.middleware';
import { DashboardService } from './dashboard.service';
import type { DashboardDto } from './dashboard.types';

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  get(@Req() req: Request): Promise<DashboardDto> {
    const user = getRequestUser(req)!;
    if (user.role !== Role.CUSTOMER) {
      throw new ApiError(HttpStatus.FORBIDDEN, { code: ErrorCode.FORBIDDEN, message: 'Customers only' });
    }
    return this.dashboard.build(user, req.header(REQUEST_ID_HEADER)!);
  }
}
