import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CreateHoldRequest } from './dto/create-hold.request';
import { HoldsService } from './holds.service';

@Controller('internal/holds')
export class HoldsController {
  constructor(private readonly holds: HoldsService) {}

  @Post()
  async create(@Body() body: CreateHoldRequest, @Res({ passthrough: true }) response: Response) {
    const { hold, created } = await this.holds.create(body);
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return hold;
  }
  @Post(':transactionId/capture') @HttpCode(HttpStatus.OK)
  capture(@Param('transactionId', ParseUUIDPipe) id: string) { return this.holds.capture(id); }
  @Post(':transactionId/release') @HttpCode(HttpStatus.OK)
  release(@Param('transactionId', ParseUUIDPipe) id: string) { return this.holds.release(id); }
}
