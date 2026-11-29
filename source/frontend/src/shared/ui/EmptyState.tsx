import type { ReactNode } from 'react';

export function EmptyState({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className="flex max-w-prose flex-col gap-2 py-8 text-gray-500">
      <p className="font-medium text-ink">{title}</p>
      {description && <p className="text-sm">{description}</p>}
    </div>
  );
}
