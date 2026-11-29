import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { paymentApi } from '../../api/payment/endpoints';
import type { BillLookupDto } from '../../api/payment/types';
import { describeError } from '../../shared/errors/error-messages';
import { useToast } from '../../shared/toast/useToast';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { TextField } from '../../shared/ui/TextField';
import { PAYMENT_ERRORS, SAVED_BILLS_QUERY_KEY } from './payment-queries';

export function SaveBillDialog({ lookup, onClose }: { lookup: BillLookupDto; onClose: () => void }) {
  const [nickname, setNickname] = useState('');
  const qc = useQueryClient();
  const toast = useToast();
  const save = useMutation({
    mutationFn: () => paymentApi.save({ billerCode: lookup.billerCode, customerCode: lookup.customerCode, nickname: nickname.trim() }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: SAVED_BILLS_QUERY_KEY }); toast.success('Đã lưu hóa đơn'); onClose(); },
  });
  return <section aria-label="Lưu hóa đơn" className="my-5 border-y border-gray-200 py-5">
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (nickname.trim()) save.mutate(); }}>
      <p className="text-sm text-gray-600">{lookup.billerCode} · {lookup.customerCode} · {lookup.customerName}</p>
      <TextField autoFocus required maxLength={50} label="Tên gợi nhớ" placeholder="Ví dụ: Điện nhà" value={nickname} onChange={(e) => setNickname(e.target.value)} />
      {save.isError && <Alert tone="error">{describeError(save.error, PAYMENT_ERRORS)}</Alert>}
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>Hủy</Button>
        <Button type="submit" loading={save.isPending} disabled={!nickname.trim()}>Lưu hóa đơn</Button></div>
    </form>
  </section>;
}
