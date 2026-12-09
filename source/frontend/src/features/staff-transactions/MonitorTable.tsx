import { Link, useNavigate } from 'react-router';
import type { StaffTransactionDto } from '../../api/transaction/types';
import { PATHS } from '../../app/paths';
import { formatDateTime } from '../../shared/format/date';
import { TXN_KIND_LABEL, TXN_STATUS_LABEL, TXN_STATUS_TONE } from '../../shared/labels/transaction-labels';
import { Badge } from '../../shared/ui/Badge';
import { EmptyState } from '../../shared/ui/EmptyState';
import { Spinner } from '../../shared/ui/Spinner';
import { TransactionAmount, TransactionIdentity } from '../transactions/TransactionIdentity';
import { isStuck } from './monitor.constants';

const HEADERS = ['Thời gian', 'Mã GD', 'Tài khoản nguồn', 'Loại', 'Số tiền', 'Trạng thái'];
export function MonitorTable({ rows, loading }: { rows?: StaffTransactionDto[]; loading: boolean }) {
  const navigate = useNavigate();
  if (loading) return <Spinner />;
  if (!rows?.length) return <EmptyState title="Không có giao dịch phù hợp" description="Thay đổi bộ lọc hoặc kiểm tra lại sau khi có giao dịch mới." />;
  return <><ul className="divide-y divide-gray-100 md:hidden">{rows.map((t) => <li key={t.id}><Link to={PATHS.staff.transaction(t.id)} className="block py-4"><div className="flex items-start gap-3"><TransactionIdentity transaction={t} /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{TXN_KIND_LABEL[t.kind]}</p><p className="mt-1 text-xs tabular-nums text-gray-500">{t.fromAccountNumber ?? 'Không có số tài khoản'}</p></div><TransactionAmount transaction={t} /></div><div className="mt-3 flex flex-wrap items-center justify-between gap-2"><Badge tone={TXN_STATUS_TONE[t.status]}>{TXN_STATUS_LABEL[t.status]}</Badge><span className="text-xs text-brand-600">Mở giao dịch</span></div><p className="mt-2 text-xs text-gray-500">{formatDateTime(t.createdAt)} · {t.id.slice(0,8)}</p>{isStuck(t) && <p className="mt-1 text-xs text-warning">Chờ xử lý lại</p>}</Link></li>)}</ul><div className="hidden overflow-x-auto md:block"><table className="w-full text-left text-sm"><thead><tr className="border-b text-gray-500">{HEADERS.map((h) => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}</tr></thead><tbody>{rows.map((t) => <tr key={t.id} className="cursor-pointer border-b border-gray-100 hover:bg-gray-50" onClick={() => navigate(PATHS.staff.transaction(t.id))}><td className="align-middle px-3 py-4 text-xs">{formatDateTime(t.createdAt)}</td><td className="align-middle px-3 py-4"><Link to={PATHS.staff.transaction(t.id)} className="text-brand-600 hover:underline">{t.id.slice(0,8)}</Link></td><td className="align-middle px-3 py-4 tabular-nums"><Link to={PATHS.staff.customer(t.userId)} className="text-brand-600 hover:underline" onClick={(e) => e.stopPropagation()}>{t.fromAccountNumber ?? '—'}</Link></td><td className="align-middle px-3 py-4">{TXN_KIND_LABEL[t.kind]}</td><td className="align-middle px-3 py-4"><TransactionAmount transaction={t} /></td><td className="align-middle px-3 py-4"><div className="flex flex-wrap gap-1"><Badge tone={TXN_STATUS_TONE[t.status]}>{TXN_STATUS_LABEL[t.status]}</Badge>{isStuck(t) && <Badge tone="warning">Chờ xử lý lại</Badge>}</div></td></tr>)}</tbody></table></div></>;
}
