import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '../../shared/ui/PageHeader';
import { ConfirmTransferDialog } from './ConfirmTransferDialog';
import { TransferForm, type TransferDraft } from './TransferForm';
import { TRANSFER_PREFILL_PARAM } from './transfer-schema';

export function TransferPage() {
  const [params] = useSearchParams();
  const [draft, setDraft] = useState<TransferDraft | null>(null);
  return (
    <>
      <PageHeader title="Chuyển tiền" />
      <div className="max-w-xl">
        <TransferForm initialRecipient={params.get(TRANSFER_PREFILL_PARAM) ?? ''} onReview={setDraft} />
      </div>
      {draft && <ConfirmTransferDialog draft={draft} onBack={() => setDraft(null)} />}
    </>
  );
}
