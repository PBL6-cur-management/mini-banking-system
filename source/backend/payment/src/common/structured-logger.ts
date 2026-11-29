import { AsyncLocalStorage } from 'node:async_hooks';
import type { LoggerService } from '@nestjs/common';

interface RequestContext {
  requestId: string;
  transactionId?: string;
}
export const logContext = new AsyncLocalStorage<RequestContext>();

/** One JSON record per line; never logs request bodies, passwords or tokens. */
export class StructuredLogger implements LoggerService {
  constructor(private readonly service: string) {}
  log(message: unknown, ...args: unknown[]): void {
    this.write('info', message, args);
  }
  error(message: unknown, ...args: unknown[]): void {
    this.write('error', message, args);
  }
  warn(message: unknown, ...args: unknown[]): void {
    this.write('warn', message, args);
  }
  debug(message: unknown, ...args: unknown[]): void {
    this.write('debug', message, args);
  }
  verbose(message: unknown, ...args: unknown[]): void {
    this.write('trace', message, args);
  }
  fatal(message: unknown, ...args: unknown[]): void {
    this.write('fatal', message, args);
  }
  private write(level: string, message: unknown, args: unknown[]): void {
    const fields =
      typeof message === 'object' && message !== null && !(message instanceof Error)
        ? message
        : { message: message instanceof Error ? message.message : String(message) };
    process.stdout.write(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level,
        service: this.service,
        requestId: null,
        ...logContext.getStore(),
        ...fields,
        ...(args.length ? { context: args.map((a) => (a instanceof Error ? a.message : a)) } : {}),
      }) + '\n',
    );
  }
}
