import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../../common/api-error';

export const DAY = 86400000;
export const localDate = (date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
export function invalid(message: string): never {
  throw new ApiError(HttpStatus.BAD_REQUEST, { code: 'VALIDATION_ERROR', message });
}
export function checkDate(value: string): void {
  const date = new Date(value + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    invalid('Invalid calendar date');
}
export function dateRange(from: string, to: string): void {
  checkDate(from);
  checkDate(to);
  if (from > to) invalid('from must be on or before to');
  if ((Date.parse(to) - Date.parse(from)) / DAY + 1 > 366)
    throw new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, {
      code: 'LIMIT_EXCEEDED',
      message: 'Date range must not exceed 366 days',
    });
}
export function dates(from: string, to: string): string[] {
  const result: string[] = [];
  for (let time = Date.parse(from); time <= Date.parse(to); time += DAY)
    result.push(new Date(time).toISOString().slice(0, 10));
  return result;
}
export function csv(rows: unknown[][]): Buffer {
  const cell = (value: unknown): string => {
    let text = String(value ?? '');
    // Spreadsheet text cannot execute formulas when a customer-controlled field starts with one.
    if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  return Buffer.from('\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n', 'utf8');
}
