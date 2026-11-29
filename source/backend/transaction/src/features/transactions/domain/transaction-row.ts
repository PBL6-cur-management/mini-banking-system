import type { Actor } from './actor';
import type { FailureReason } from './failure-reason';
import type { TxnKind } from './txn-kind';
import type { TxnStatus } from './txn-status';

export interface TransactionRow {
  id: string;
  user_id: string;
  idempotency_key: string;
  request_hash: string;
  kind: TxnKind;
  status: TxnStatus;
  failure_reason: FailureReason | null;
  amount: number;
  from_account_id: string;
  from_account_number: string | null;
  to_account_number: string | null;
  to_account_id: string | null;
  to_user_id: string | null;
  to_masked_name: string | null;
  biller_code: string | null;
  bill_code: string | null;
  description: string | null;
  created_at: Date;
  updated_at: Date;
  completed_at: Date | null;
}

export interface HistoryRow {
  from_status: TxnStatus | null;
  to_status: TxnStatus;
  actor: Actor;
  note: string | null;
  created_at: Date;
}
