import { Link, useNavigate } from 'react-router';
import type { StaffTransactionDto } from '../../api/transaction/types';
import { PATHS } from '../../app/paths';
import { formatDateTime } from '../../shared/format/date';
import { TXN_KIND_LABEL, TXN_STATUS_LABEL, TXN_STATUS_TONE } from '../../shared/labels/transaction-labels';
import { Badge } from '../../shared/ui/Badge';
import { EmptyState } from '../../shared/ui/EmptyState';
import { MoneyText } from '../../shared/ui/MoneyText';
import { Spinner } from '../../shared/ui/Spinner';
import { isStuck } from './monitor.constants';

const SHORT_ID_LENGTH = 8;
const HEADERS = ['Thời gian', 'Mã GD', 'Tài khoản nguồn', 'Loại', 'Số tiền', 'Trạng thái'];

export function MonitorTable({ rows, loading }: { rows?: StaffTransactionDto[]; loading: boolean }) {
  const navigate = useNavigate();
  if (loading) return <Spinner />;
  if (!rows?.length) return <EmptyState title="Không có giao dịch phù hợp" />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b text-gray-500">{HEADERS.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id} className="cursor-pointer border-b border-gray-100 hover:bg-gray-50" onClick={() => navigate(PATHS.staff.transaction(t.id))}>
              <td className="px-3 py-3">{formatDateTime(t.createdAt)}</td>
              <td className="px-3 py-3 font-mono">{t.id.slice(0, SHORT_ID_LENGTH)}</td>
              <td className="px-3 py-3 font-mono">
                <Link to={PATHS.staff.customer(t.userId)} className="text-brand-600 hover:underline" onClick={(e) => e.stopPropagation()}>
                  {t.fromAccountNumber ?? '—'}
                </Link>
              </td>
              <td className="px-3 py-3">{TXN_KIND_LABEL[t.kind]}</td>
              <td className="px-3 py-3"><MoneyText amount={t.amount} /></td>
              <td className="px-3 py-3">
                <div className="flex flex-wrap gap-1">
                  <Badge tone={TXN_STATUS_TONE[t.status]}>{TXN_STATUS_LABEL[t.status]}</Badge>
                  {isStuck(t) && <Badge tone="warning">Chờ xử lý lại</Badge>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
