import clsx from 'clsx';
import type { ReactNode } from 'react';

export type AlertTone = 'error' | 'warning' | 'info' | 'success';

const TONE_CLASS: Record<AlertTone, string> = {
  error: 'border-debit/30 bg-red-50 text-debit',
  warning: 'border-warning/30 bg-amber-50 text-warning',
  info: 'border-blue-200 bg-blue-50 text-blue-800',
  success: 'border-credit/30 bg-brand-50 text-credit',
};

export function Alert({
  tone = 'info',
  requestId,
  children,
}: {
  tone?: AlertTone;
  requestId?: string | null;
  children: ReactNode;
}) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={clsx('rounded-lg border px-4 py-3 text-sm', TONE_CLASS[tone])}>
      <div>{children}</div>
      {requestId && <div className="mt-1 text-xs opacity-70">Mã yêu cầu: {requestId}</div>}
    </div>
  );
}
