import clsx from 'clsx';
import { Loader2 } from 'lucide-react';

type Size = 'sm' | 'md' | 'lg';

const SIZE_CLASS: Record<Size, string> = {
  sm: 'size-4',
  md: 'size-6',
  lg: 'size-10',
};

export function Spinner({ size = 'md', className }: { size?: Size; className?: string }) {
  if (size !== 'sm') return <div role="status" aria-label="Đang tải dữ liệu" aria-busy="true" className={clsx('loading-skeleton', className)}><span /><span /><span /></div>;
  return <Loader2 role="status" aria-label="Đang tải" className={clsx('animate-spin', SIZE_CLASS[size], className)} />;
}

export function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-8 text-brand-600">
      <Spinner size="lg" />
    </div>
  );
}
