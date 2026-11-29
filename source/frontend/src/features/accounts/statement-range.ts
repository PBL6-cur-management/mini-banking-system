import { toVnDateKey } from '../../shared/format/date';

export const StatementPreset = { LAST_7: '7d', LAST_30: '30d', THIS_MONTH: 'month', CUSTOM: 'custom' } as const;
export type StatementPreset = (typeof StatementPreset)[keyof typeof StatementPreset];
export const DEFAULT_PRESET = StatementPreset.LAST_30;
const PRESET_DAYS = { [StatementPreset.LAST_7]: 7, [StatementPreset.LAST_30]: 30 } as const;
const DAY_MS = 24 * 60 * 60 * 1000;
const VN_MIDNIGHT = 'T00:00:00+07:00';
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_DAY_LENGTH = 2;
export const STATEMENT_PAGE_SIZE = 20;
export interface StatementRange { preset: StatementPreset; from?: string; to?: string }

export function presetRange(preset: StatementPreset, now = new Date()): { from: string; to: string } | null {
  if (preset === StatementPreset.CUSTOM) return null;
  const to = toVnDateKey(now.toISOString());
  if (preset === StatementPreset.THIS_MONTH) return { from: `${to.slice(0, -MONTH_DAY_LENGTH)}01`, to };
  const start = new Date(new Date(`${to}${VN_MIDNIGHT}`).getTime() - (PRESET_DAYS[preset] - 1) * DAY_MS);
  return { from: toVnDateKey(start.toISOString()), to };
}

export function readRange(params: URLSearchParams): StatementRange {
  const raw = params.get('preset');
  const preset = Object.values(StatementPreset).find((value) => value === raw) ?? DEFAULT_PRESET;
  if (preset !== StatementPreset.CUSTOM) return { preset, ...presetRange(preset)! };
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  return { preset, from: DATE_PATTERN.test(from) ? from : undefined, to: DATE_PATTERN.test(to) ? to : undefined };
}

export function toParams(range: StatementRange): URLSearchParams {
  const params = new URLSearchParams({ preset: range.preset });
  if (range.from) params.set('from', range.from);
  if (range.to) params.set('to', range.to);
  return params;
}
export function withPage(previous: URLSearchParams, page: number): URLSearchParams {
  const params = new URLSearchParams(previous);
  params.set('page', String(page));
  return params;
}
