import { Link } from 'react-router';
import type { QuickAction } from './quick-actions';

export function QuickActions({ actions }: { actions: QuickAction[] }) {
  if (actions.length === 0) return null;
  return (
    <nav aria-label='Thao tác nhanh' className='grid grid-cols-4 gap-3'>
      {actions.map((action) => (
        <Link
          key={action.to}
          to={action.to}
          className='flex flex-col items-center gap-2 rounded-card border border-gray-200 bg-white p-3 text-center text-sm transition hover:border-brand-600 hover:bg-brand-50'
        >
          <span className='rounded-xl bg-brand-50 p-3 text-brand-600'>
            <action.icon className='size-6' />
          </span>
          {action.label}
        </Link>
      ))}
    </nav>
  );
}
