import { useState } from 'react';
import type { AccountDto, CashOperationDto, CashOperationRequest, CashOperationType } from '../../api/account/types';
import { CashForm } from './CashForm';
import { CashReceipt } from './CashReceipt';
import { ConfirmCashDialog } from './ConfirmCashDialog';

interface Confirmation { type: CashOperationType; request: CashOperationRequest }
interface Receipt { op: CashOperationDto; replayed: boolean }

export function StaffCashPanel({ account }: { account: AccountDto }) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  return <>
    {receipt ? <CashReceipt {...receipt} onNew={() => setReceipt(null)} />
      : <div className="no-print"><CashForm key={account.id} account={account} onConfirm={(type, request) => setConfirmation({ type, request })} /></div>}
    {confirmation && <ConfirmCashDialog {...confirmation} account={account} onCancel={() => setConfirmation(null)}
      onDone={(result) => { setReceipt(result); setConfirmation(null); }} />}
  </>;
}
