import { All, Controller, Next, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { NextFunction, Request, Response } from 'express';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { ProxyService } from './proxy.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class ProxyController {
  constructor(private readonly proxy: ProxyService) {}

  @Post('auth/login')
  @UseGuards(ThrottlerGuard)
  login(@Req() req: Request, @Res() res: Response, @Next() next: NextFunction): void {
    this.proxy.forward(req, res, next);
  }

  @All('*path')
  forward(@Req() req: Request, @Res() res: Response, @Next() next: NextFunction): void {
    this.proxy.forward(req, res, next);
  }
}
