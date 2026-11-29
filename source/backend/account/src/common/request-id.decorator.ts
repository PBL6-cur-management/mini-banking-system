import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { REQUEST_ID_HEADER } from './request-id.middleware';

export const RequestId = createParamDecorator((_: unknown, context: ExecutionContext): string | null =>
  context.switchToHttp().getRequest<Request>().header(REQUEST_ID_HEADER) ?? null);
