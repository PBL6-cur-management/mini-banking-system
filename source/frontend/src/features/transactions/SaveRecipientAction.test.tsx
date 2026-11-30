import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { accountApi, beneficiaryApi } from '../../api/account/endpoints';
import type { BeneficiaryDto } from '../../api/account/types';
import { ApiRequestError } from '../../api/client';
import { ToastProvider } from '../../shared/toast/ToastProvider';
import { SaveRecipientAction } from './SaveRecipientAction';

vi.mock('../../api/account/endpoints', () => ({
  accountApi: { lookup: vi.fn() },
  beneficiaryApi: { list: vi.fn(), create: vi.fn() },
}));
const recipient: BeneficiaryDto = {
  id: 'saved-1', accountNumber: '1000000002', maskedName: 'BINH', nickname: 'Bình',
  accountStatus: 'ACTIVE', createdAt: '2026-11-30T00:00:00Z',
};
let client: QueryClient;
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(beneficiaryApi.list).mockReset().mockResolvedValue([]);
  vi.mocked(beneficiaryApi.create).mockReset();
  vi.mocked(accountApi.lookup).mockResolvedValue({ accountNumber: recipient.accountNumber, maskedName: 'BINH', status: 'ACTIVE' });
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
afterEach(() => { cleanup(); client.clear(); });
function setup() {
  return render(<QueryClientProvider client={client}><MemoryRouter><ToastProvider>
    <SaveRecipientAction accountNumber={recipient.accountNumber} />
  </ToastProvider></MemoryRouter></QueryClientProvider>);
}

it('shows a saved recipient without offering a duplicate create', async () => {
  vi.mocked(beneficiaryApi.list).mockResolvedValue([recipient]);
  setup();
  expect(await screen.findByRole('link', { name: 'Quản lý người nhận' })).toBeTruthy();
  expect(screen.getAllByText('Đã lưu người nhận').length).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: 'Lưu người nhận' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Quản lý người nhận' }).getAttribute('href')).toBe('/beneficiaries');
});

it('does not offer create when the directory cannot be checked and allows retry', async () => {
  vi.mocked(beneficiaryApi.list).mockRejectedValueOnce(new Error('Offline'));
  setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại danh bạ' }));
  await waitFor(() => expect((screen.getByRole('button', { name: 'Lưu người nhận' }) as HTMLButtonElement).disabled).toBe(false));
  expect(beneficiaryApi.create).not.toHaveBeenCalled();
});

it.each(['success', 'duplicate'] as const)('refreshes the directory after %s and closes the form', async (outcome) => {
  setup();
  const opener = await screen.findByRole('button', { name: 'Lưu người nhận' });
  await waitFor(() => expect((opener as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(opener);
  const dialog = await screen.findByRole('dialog');
  const save = within(dialog).getByRole('button', { name: 'Lưu người nhận' });
  await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false));
  vi.mocked(beneficiaryApi.list).mockResolvedValue([recipient]);
  if (outcome === 'success') vi.mocked(beneficiaryApi.create).mockResolvedValue(recipient);
  else vi.mocked(beneficiaryApi.create).mockRejectedValue(new ApiRequestError(409, { code: 'ALREADY_EXISTS', message: 'Already exists', requestId: null }));
  fireEvent.click(save);
  expect(await screen.findByRole('link', { name: 'Quản lý người nhận' })).toBeTruthy();
  expect(screen.getAllByText('Đã lưu người nhận').length).toBeGreaterThan(0);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(beneficiaryApi.create).toHaveBeenCalledTimes(1);
});
