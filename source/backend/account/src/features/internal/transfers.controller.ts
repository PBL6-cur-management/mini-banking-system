import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { InternalTransferRequest } from './dto/internal-transfer.request';
import { TransfersService } from './transfers.service';

@Controller('internal/transfers')
export class TransfersController {
  constructor(private readonly transfers: TransfersService) {}
  @Post() @HttpCode(HttpStatus.OK)
  transfer(@Body() body: InternalTransferRequest) { return this.transfers.transfer(body); }
}
