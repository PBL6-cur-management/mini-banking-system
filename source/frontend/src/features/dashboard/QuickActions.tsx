import { Link } from 'react-router';
import type { QuickAction } from './quick-actions';

export function QuickActions({ actions }: { actions: QuickAction[] }) {
  return <nav aria-label="Thao tác nhanh" className="quick-services grid grid-cols-4">{actions.map((action) => <Link key={action.to} to={action.to} className="service-link rounded-lg"><action.icon aria-hidden="true" className="size-[18px]" />{action.label}</Link>)}</nav>;
}
