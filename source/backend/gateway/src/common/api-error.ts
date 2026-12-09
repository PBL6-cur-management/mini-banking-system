import { HttpException, HttpStatus } from '@nestjs/common';

export interface ErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  requestId?: string | null;
  details?: ErrorDetail[];
}

export class ApiError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly body: ApiErrorBody,
  ) {
    super(body, status);
  }
}
