import clsx from 'clsx';
import { formatSignedVnd, formatVnd } from '../format/money';
import { useHideAmounts } from '../privacy/useHideAmounts';

const MASK = '••••••';

export function MoneyText({ amount, sign, className }: {
  amount: number;
  sign?: 'IN' | 'OUT';
  className?: string;
}) {
  const [hidden] = useHideAmounts();
  const text = hidden ? MASK : sign ? formatSignedVnd(amount, sign) : formatVnd(amount);
  return (
    <span className={clsx('tabular-nums', sign === 'IN' && 'text-credit', sign === 'OUT' && 'text-debit', className)}>
      {text}
    </span>
  );
}
