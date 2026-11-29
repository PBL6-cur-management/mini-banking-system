import { ArrowLeftRight, Copy, Eye, EyeOff, Receipt } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { PATHS } from '../../app/paths';
import type { AccountDto } from '../../api/account/types';
import { ACCOUNT_STATUS_LABEL, ACCOUNT_STATUS_TONE } from '../../shared/labels/account-labels';
import { useHideAmounts } from '../../shared/privacy/useHideAmounts';
import { useToast } from '../../shared/toast/useToast';
import { Badge } from '../../shared/ui/Badge';
import { EmptyState } from '../../shared/ui/EmptyState';
import { MoneyText } from '../../shared/ui/MoneyText';
import { OpenAccountButton } from '../accounts/OpenAccountButton';

export function AccountCards({ accounts }: { accounts: AccountDto[] }) {
  const accountSelectId = useId();
  const [hidden, toggle] = useHideAmounts();
  const [accountId, setAccountId] = useState('');
  const toast = useToast();
  const visible = accounts.filter((a) => a.status !== 'CLOSED');
  const account = visible.find((a) => a.id === accountId) ?? visible[0];
  const VisibilityIcon = hidden ? EyeOff : Eye;
  async function copy(number: string) {
    try {
      await navigator.clipboard.writeText(number);
      toast.success('Đã sao chép số tài khoản');
    } catch {
      toast.error('Không thể sao chép số tài khoản.');
    }
  }
  if (!account)
    return (
      <section className="workspace-section">
        <h2 className="text-lg font-semibold">Tài khoản của tôi</h2>
        <EmptyState
          title="Bạn chưa có tài khoản"
          description="Mở tài khoản thanh toán để nhận tiền, chuyển tiền và thanh toán hóa đơn."
        />
        <OpenAccountButton />
      </section>
    );
  return (
    <section className="account-field" aria-label="Tài khoản của tôi">
      <div className="min-w-0">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 sm:max-w-md">
          <label htmlFor={accountSelectId} className="min-w-0 text-xs text-gray-500">
            Tài khoản thanh toán
          </label>
          <div className="justify-self-end whitespace-nowrap">
            <Badge tone={ACCOUNT_STATUS_TONE[account.status]}>{ACCOUNT_STATUS_LABEL[account.status]}</Badge>
          </div>
          <select
            id={accountSelectId}
            value={account.id}
            onChange={(e) => setAccountId(e.target.value)}
            className="block h-9 max-w-full justify-self-start rounded pr-2 text-sm font-semibold tabular-nums"
          >
            {visible.map((a) => (
              <option key={a.id} value={a.id}>
                {a.accountNumber}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 justify-self-end">
            <button
              type="button"
              className="flex size-11 items-center justify-center rounded-lg text-gray-500 hover:bg-white"
              aria-label={`Sao chép số tài khoản ${account.accountNumber}`}
              onClick={() => void copy(account.accountNumber)}
            >
              <Copy aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              onClick={toggle}
              aria-label={hidden ? 'Hiện số tiền' : 'Ẩn số tiền'}
              aria-pressed={hidden}
              className="flex size-11 items-center justify-center rounded-lg text-gray-500 hover:bg-white"
            >
              <VisibilityIcon aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="text-sm text-gray-600">Số dư khả dụng</p>
          <MoneyText
            amount={account.availableBalance}
            className="text-[28px] font-semibold leading-tight tracking-tight"
          />
        </div>
        {account.balance !== account.availableBalance && (
          <p className="mt-2 text-xs text-gray-500">
            Số dư ghi sổ: <MoneyText amount={account.balance} />
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <Link
          to={PATHS.transfer}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-brand-600 px-3 py-3 text-sm font-semibold sm:px-5 text-white hover:bg-brand-700"
        >
          <ArrowLeftRight aria-hidden="true" className="size-4" />
          Chuyển tiền
        </Link>
        <Link
          to={PATHS.bills}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white bg-white px-3 py-3 text-sm font-semibold sm:px-5 text-brand-700 hover:border-brand-600"
        >
          <Receipt aria-hidden="true" className="size-4" />
          Hóa đơn
        </Link>
      </div>
    </section>
  );
}
