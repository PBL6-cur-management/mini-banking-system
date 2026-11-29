import type { CashOperationDto } from '../../api/account/types';
import { formatDateTime } from '../../shared/format/date';
import { formatVnd } from '../../shared/format/money';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';

export function CashReceipt({ op, replayed, onNew }: { op: CashOperationDto; replayed: boolean; onNew: () => void }) {
  return <Card className="form-sheet space-y-4"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-4"><h2 className="text-xl font-semibold">{op.type === 'DEPOSIT' ? 'Phiếu nộp tiền' : 'Phiếu rút tiền'}</h2><Badge tone="success">Thành công</Badge></div>
    {replayed && <Badge tone="neutral">Đã ghi trước đó</Badge>}
    <div className="rounded-lg bg-[#eefaf8] p-4"><p className="text-sm text-gray-600">Số tiền {op.type === 'DEPOSIT' ? 'đã nộp' : 'đã rút'}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatVnd(op.amount)}</p></div>
    <dl className="space-y-2 text-sm"><div><dt className="text-gray-500">Mã phiếu</dt><dd className="break-all">{op.id}</dd></div>
      <div><dt className="text-gray-500">Thời gian</dt><dd>{formatDateTime(op.createdAt)}</dd></div>
      <div><dt className="text-gray-500">Số tài khoản</dt><dd>{op.accountNumber}</dd></div>
      <div><dt className="text-gray-500">Số dư sau giao dịch</dt><dd>{formatVnd(op.balanceAfter)}</dd></div>
      <div><dt className="text-gray-500">Nhân viên</dt><dd className="break-all">{op.staffId}</dd></div>
      <div><dt className="text-gray-500">Ghi chú</dt><dd>{op.note ?? '—'}</dd></div></dl>
    <div className="no-print flex flex-wrap gap-2"><Button variant="secondary" onClick={() => window.print()}>In phiếu</Button>
      <Button onClick={onNew}>Giao dịch mới</Button></div></Card>;
}
