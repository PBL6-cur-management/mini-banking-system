import type { ReactNode } from 'react';
import clsx from 'clsx';
import { Copy } from 'lucide-react';
import type { AccountDto } from '../../api/account/types';
import { useLinkProps } from '../../shared/hooks/useLinkProps';
import { formatDay } from '../../shared/format/date';
import { ACCOUNT_STATUS_LABEL, ACCOUNT_STATUS_TONE } from '../../shared/labels/account-labels';
import { useToast } from '../../shared/toast/useToast';
import { Alert } from '../../shared/ui/Alert';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { MoneyText } from '../../shared/ui/MoneyText';

export function AccountSummaryCard({ account, showOwner = false, actions, to }: { account: AccountDto; showOwner?: boolean; actions?: ReactNode; to?: string }) {
  const toast = useToast();
  const linkProps = useLinkProps();
  async function copy() {
    try { await navigator.clipboard.writeText(account.accountNumber); toast.success('Đã sao chép số tài khoản'); }
    catch { toast.error('Không thể sao chép số tài khoản.'); }
  }
  return <Card className={clsx('space-y-4', to && 'cursor-pointer transition-colors hover:bg-brand-50')} {...(to ? linkProps(to) : {})}>
    <div className="flex flex-wrap items-center justify-between gap-3"><div>
      <p className="mb-1 text-xs text-gray-500">Tài khoản thanh toán</p><div className="flex items-center gap-2"><span className="text-lg font-semibold tabular-nums text-brand-700">{account.accountNumber}</span>
        <button type="button" className="rounded p-2 text-brand-600" aria-label="Sao chép số tài khoản" onClick={(event) => { event.stopPropagation(); void copy(); }}><Copy className="size-4" /></button></div>
      {showOwner && <p>{account.ownerName}</p>}
    </div><Badge tone={ACCOUNT_STATUS_TONE[account.status]}>{ACCOUNT_STATUS_LABEL[account.status]}</Badge></div>
    <div><p className="text-sm text-gray-500">Số dư khả dụng</p><MoneyText amount={account.availableBalance} className="text-2xl font-semibold" />{account.balance !== account.availableBalance && <p className="mt-1 text-xs text-gray-500">Số dư ghi sổ: <MoneyText amount={account.balance} /></p>}</div>
    {account.status === 'FROZEN' && <Alert tone="warning">Tài khoản đang bị khóa. Liên hệ quầy giao dịch.</Alert>}
    {account.status === 'CLOSED' && account.closedAt && <p className="text-sm text-gray-500">Đã đóng ngày {formatDay(account.closedAt)}</p>}
    {account.status !== 'CLOSED' && actions}
  </Card>;
}
