import { useState } from 'react';
import type { AccountDto, CashOperationRequest, CashOperationType } from '../../api/account/types';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { MoneyInput } from '../../shared/ui/MoneyInput';
import { TextField } from '../../shared/ui/TextField';

const NOTE_MAX_LENGTH = 140;
export function CashForm({ account, onConfirm }: { account: AccountDto; onConfirm: (type: CashOperationType, request: CashOperationRequest) => void }) {
  const [type, setType] = useState<CashOperationType>('DEPOSIT');
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState('');
  const exceeds = type === 'WITHDRAWAL' && amount > account.availableBalance;
  const valid = account.status === 'ACTIVE' && Number.isSafeInteger(amount) && amount > 0 && !exceeds;
  return <Card className="form-sheet"><form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (valid) onConfirm(type, { accountNumber: account.accountNumber, amount, ...(note ? { note } : {}) }); }}>
    <div className="flex gap-2" role="group" aria-label="Loại giao dịch"><Button type="button" aria-pressed={type === 'DEPOSIT'} variant={type === 'DEPOSIT' ? 'primary' : 'secondary'} onClick={() => setType('DEPOSIT')}>Nộp tiền</Button>
      <Button type="button" aria-pressed={type === 'WITHDRAWAL'} variant={type === 'WITHDRAWAL' ? 'primary' : 'secondary'} onClick={() => setType('WITHDRAWAL')}>Rút tiền</Button></div>
    <MoneyInput label="Số tiền" value={amount} onChange={setAmount} error={exceeds ? 'Vượt số dư khả dụng' : undefined} />
    <TextField label="Ghi chú" value={note} maxLength={NOTE_MAX_LENGTH} onChange={(event) => setNote(event.target.value)} hint={`${note.length}/${NOTE_MAX_LENGTH}`} />
    {account.status !== 'ACTIVE' && <p className="text-sm text-warning">Tài khoản không hoạt động, không thể giao dịch.</p>}
    <Button type="submit" disabled={!valid}>{type === 'DEPOSIT' ? 'Nộp tiền' : 'Rút tiền'}</Button>
  </form></Card>;
}
