import clsx from 'clsx';
import type { ReactNode } from 'react';

export type BadgeTone = 'success' | 'danger' | 'warning' | 'neutral';

const TONE_CLASS: Record<BadgeTone, string> = {
  success: 'bg-brand-50 text-credit',
  danger: 'bg-red-50 text-debit',
  warning: 'bg-amber-50 text-warning',
  neutral: 'bg-gray-100 text-gray-700',
};

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', TONE_CLASS[tone])}>
      {children}
    </span>
  );
}
