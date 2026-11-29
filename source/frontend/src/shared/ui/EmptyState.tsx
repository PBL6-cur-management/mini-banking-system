import { Inbox } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-center text-gray-500">
      <Inbox className="size-10" />
      <p className="font-medium text-ink">{title}</p>
      {description && <p className="text-sm">{description}</p>}
    </div>
  );
}
