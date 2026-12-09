import { BatchTransferPanel } from '../transactions/BatchTransferPanel';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '../../shared/ui/PageHeader';
import { ConfirmTransferDialog } from './ConfirmTransferDialog';
import { TransferForm, type TransferDraft } from './TransferForm';
import { TRANSFER_PREFILL_PARAM } from './transfer-schema';
import { TXN_MAX_AMOUNT, TXN_MIN_AMOUNT } from '../../api/transaction/limits';
import { formatVnd } from '../../shared/format/money';

export function TransferPage() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [batchOpened, setBatchOpened] = useState(false);
  const [draft, setDraft] = useState<TransferDraft | null>(null);
  return (
    <>
      <PageHeader title="Chuyển tiền" subtitle="Chọn tài khoản nguồn và kiểm tra người nhận trước khi xác nhận." />
      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Hình thức chuyển tiền">
        <button id="single-transfer-tab" role="tab" aria-selected={mode === 'single'} aria-controls="single-transfer-panel" className={`min-h-11 rounded-lg px-4 font-medium ${mode === 'single' ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-100'}`} onClick={() => setMode('single')}>Chuyển từng lệnh</button>
        <button id="batch-transfer-tab" role="tab" aria-selected={mode === 'batch'} aria-controls="batch-transfer-panel" className={`min-h-11 rounded-lg px-4 font-medium ${mode === 'batch' ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-100'}`} onClick={() => { setMode('batch'); setBatchOpened(true); }}>Chuyển theo lô</button>
      </div>
      <div id="batch-transfer-panel" role="tabpanel" aria-labelledby="batch-transfer-tab" hidden={mode !== 'batch'}>{batchOpened && <BatchTransferPanel />}</div>
      <div id="single-transfer-panel" role="tabpanel" aria-labelledby="single-transfer-tab" hidden={mode !== 'single'}><div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(240px,2fr)]">
        <TransferForm initialRecipient={params.get(TRANSFER_PREFILL_PARAM) ?? ''} onReview={setDraft} />
        <aside className="workspace-section"><h2 className="text-lg font-semibold">Trước khi xác nhận</h2><dl className="mt-4 divide-y divide-gray-200 text-sm"><div className="py-3"><dt className="font-semibold">Kiểm tra người nhận</dt><dd className="mt-1 text-gray-500">Đối chiếu số tài khoản và tên người nhận được hiển thị.</dd></div><div className="py-3"><dt className="font-semibold">Hạn mức mỗi giao dịch</dt><dd className="mt-1 text-gray-500">Từ {formatVnd(TXN_MIN_AMOUNT)} đến {formatVnd(TXN_MAX_AMOUNT)}.</dd></div><div className="py-3"><dt className="font-semibold">Theo dõi kết quả</dt><dd className="mt-1 text-gray-500">Giao dịch và biên lai được lưu trong Lịch sử giao dịch.</dd></div></dl></aside>
      </div>
      </div>
      {draft && <ConfirmTransferDialog draft={draft} onBack={() => setDraft(null)} />}
    </>
  );
}
