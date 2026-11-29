import { Copy, Eye, EyeOff } from 'lucide-react';
import { Link } from 'react-router';
import { PATHS } from '../../app/paths';
import type { AccountDto, AccountStatus } from '../../api/account/types';
import { ACCOUNT_STATUS_LABEL, ACCOUNT_STATUS_TONE } from '../../shared/labels/account-labels';
import { useLinkProps } from '../../shared/hooks/useLinkProps';
import { useHideAmounts } from '../../shared/privacy/useHideAmounts';
import { useToast } from '../../shared/toast/useToast';
import { Badge } from '../../shared/ui/Badge';
import { EmptyState } from '../../shared/ui/EmptyState';
import { MoneyText } from '../../shared/ui/MoneyText';
import { OpenAccountButton } from '../accounts/OpenAccountButton';

const CLOSED_STATUS: AccountStatus = 'CLOSED';
const ACTIVE_STATUS: AccountStatus = 'ACTIVE';

export function AccountCards({ accounts }: { accounts: AccountDto[] }) {
  const [hidden, toggle] = useHideAmounts();
  const toast = useToast();
  const linkProps = useLinkProps();
  const visibleAccounts = accounts.filter((account) => account.status !== CLOSED_STATUS);
  const closedCount = accounts.length - visibleAccounts.length;
  const totalBalance = visibleAccounts.reduce((total, account) => total + account.balance, 0);
  const VisibilityIcon = hidden ? EyeOff : Eye;

  async function copyAccountNumber(accountNumber: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(accountNumber);
      toast.success('Đã sao chép số tài khoản');
    } catch {
      toast.error('Không thể sao chép số tài khoản. Vui lòng thử lại.');
    }
  }

  return (
    <section aria-labelledby='accounts-heading' className='space-y-4'>
      <div className='flex items-start justify-between gap-4'>
        <div>
          <h1 id='accounts-heading' className='text-xl font-semibold'>Tài khoản của tôi</h1>
          <p className='mt-2 text-sm text-gray-500'>Tổng số dư</p>
          <MoneyText amount={totalBalance} className='text-2xl font-semibold' />
        </div>
        <button
          type='button'
          onClick={toggle}
          aria-label={hidden ? 'Hiện số tiền' : 'Ẩn số tiền'}
          aria-pressed={hidden}
          className='rounded-lg p-3 text-brand-600 transition hover:bg-brand-50'
        >
          <VisibilityIcon className='size-5' />
        </button>
      </div>
      {visibleAccounts.length === 0 ? <div className='text-center'><EmptyState title='Bạn chưa có tài khoản' /><OpenAccountButton /></div> : (
        <div className='flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2'>
          {visibleAccounts.map((account) => (
            <article
              key={account.id}
              {...linkProps(PATHS.account(account.id))}
              className='min-w-[280px] cursor-pointer transition hover:shadow-md flex-1 snap-start rounded-card bg-linear-to-br from-brand-600 to-brand-700 p-5 text-white shadow-sm'
            >
              <div className='flex items-center justify-between gap-3'>
                <h2 className='text-sm text-white/80'>Tài khoản thanh toán</h2>
                {account.status !== ACTIVE_STATUS && (
                  <Badge tone={ACCOUNT_STATUS_TONE[account.status]}>{ACCOUNT_STATUS_LABEL[account.status]}</Badge>
                )}
              </div>
              <div className='mt-3 flex items-center gap-2'>
                <span className='font-medium tracking-wider'>{account.accountNumber}</span>
                <button
                  type='button'
                  onClick={(event) => { event.stopPropagation(); void copyAccountNumber(account.accountNumber); }}
                  aria-label={`Sao chép số tài khoản ${account.accountNumber}`}
                  className='rounded p-2 transition hover:bg-white/15'
                >
                  <Copy className='size-4' />
                </button>
              </div>
              <MoneyText amount={account.balance} className='mt-4 block text-[28px] font-semibold' />
              {account.availableBalance !== account.balance && (
                <p className='mt-2 text-sm text-white/80'>
                  Khả dụng: <MoneyText amount={account.availableBalance} />
                </p>
              )}
            </article>
          ))}
        </div>
      )}
      {closedCount > 0 && <Link to={PATHS.accounts} className='text-sm text-gray-500 hover:underline'>Tài khoản đã đóng: {closedCount}</Link>}
    </section>
  );
}
