import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({ title, description, icon: Icon }: { title: string; description?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className={`flex max-w-prose flex-col gap-2 py-8 text-gray-500${Icon ? ' items-center text-center' : ''}`}>
      {Icon && <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-gray-100 text-gray-500"><Icon aria-hidden="true" className="size-5" /></span>}
      <p className="font-medium text-ink">{title}</p>
      {description && <p className="text-sm">{description}</p>}
    </div>
  );
}
