import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TransactionFilters } from './TransactionFilters';

afterEach(cleanup);

it.each([['PENDING', 'Chờ xử lý'], ['FUNDS_HELD', 'Đang giữ tiền'], ['PAYMENT_CONFIRMED', 'Đang hoàn tất'], ['COMPENSATING', 'Đang giải phóng tiền giữ']] as const)(
  'lets customers select %s using the API status and marks it selected', (status, label) => {
    const onChange = vi.fn();
    render(<TransactionFilters status={status} onChange={onChange} />);
    const button = screen.getByRole('button', { name: label });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(onChange).toHaveBeenCalledWith('status', status);
  },
);

it('keeps the existing kind and completed/failed filters available', () => {
  const onChange = vi.fn();
  render(<TransactionFilters kind="BILL_PAYMENT" onChange={onChange} />);
  fireEvent.click(screen.getByRole('button', { name: 'Thất bại' }));
  expect(onChange).toHaveBeenCalledWith('status', 'FAILED');
  fireEvent.click(screen.getByRole('button', { name: 'Mọi trạng thái' }));
  expect(onChange).toHaveBeenLastCalledWith('status', undefined);
});
