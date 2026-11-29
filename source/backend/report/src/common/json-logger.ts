import { LoggerService } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
export const logContext = new AsyncLocalStorage<{ requestId: string }>();
export class JsonLogger implements LoggerService {
  private write(level: string, message: unknown, optional: unknown[]): void {
    const details =
      message instanceof Error
        ? { message: message.message, stack: message.stack }
        : typeof message === 'object' && message !== null
          ? message
          : { message: String(message) };
    const record = {
      timestamp: new Date().toISOString(),
      level,
      service: 'report',
      requestId: null,
      ...logContext.getStore(),
      ...details,
      context: optional.find((value) => typeof value === 'string') ?? undefined,
    };
    const line = JSON.stringify(record);
    if (level === 'error') process.stderr.write(line + '\n');
    else process.stdout.write(line + '\n');
  }
  log(message: unknown, ...optional: unknown[]): void {
    this.write('info', message, optional);
  }
  error(message: unknown, ...optional: unknown[]): void {
    this.write('error', message, optional);
  }
  warn(message: unknown, ...optional: unknown[]): void {
    this.write('warn', message, optional);
  }
  debug(message: unknown, ...optional: unknown[]): void {
    this.write('debug', message, optional);
  }
  verbose(message: unknown, ...optional: unknown[]): void {
    this.write('debug', message, optional);
  }
  fatal(message: unknown, ...optional: unknown[]): void {
    this.write('error', message, optional);
  }
}
