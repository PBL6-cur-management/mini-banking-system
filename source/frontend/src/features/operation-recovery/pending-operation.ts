import { z } from 'zod';
import { UserActionError } from '../../shared/errors/UserActionError';

const amount = z.number().int().positive().safe();
const accountNumber = z.string().regex(/^\d{10}$/);
const commandSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('TRANSFER'), sourceNumber: accountNumber, body: z.object({
    fromAccountId: z.string().uuid(), toAccountNumber: accountNumber, amount,
    description: z.string().max(140).optional(),
  }) }),
  z.object({ kind: z.literal('BILL_PAYMENT'), sourceNumber: accountNumber, body: z.object({
    fromAccountId: z.string().uuid(), billerCode: z.string().min(1), billCode: z.string().min(1), amount,
  }) }),
  z.object({ kind: z.literal('DEPOSIT'), body: z.object({ accountNumber, amount, note: z.string().max(140).optional() }) }),
  z.object({ kind: z.literal('WITHDRAWAL'), body: z.object({ accountNumber, amount, note: z.string().max(140).optional() }) }),
]);
const pendingSchema = z.object({
  version: z.literal(1), userId: z.string().uuid(), key: z.string().uuid(),
  createdAt: z.string().datetime(), command: commandSchema,
});
export type FinancialCommand = z.infer<typeof commandSchema>;
export type PendingOperation = z.infer<typeof pendingSchema>;
export const normalizeCommand = (command: FinancialCommand) => commandSchema.parse(command);

const STORAGE_PREFIX = 'minibank.pending-operation.v1.';
const listeners = new Set<() => void>();
let revision = 0;
export function notifyOperationChange() { revision++; listeners.forEach((listener) => listener()); }
export const operationRevision = () => revision;
export function subscribeOperations(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Per user and tab: survives reload/navigation without sharing another user's request. */
export function readPendingOperation(userId: string): PendingOperation | null {
  let raw: string | null;
  try { raw = sessionStorage.getItem(STORAGE_PREFIX + userId); }
  catch { throw new UserActionError('Trình duyệt không cho lưu yêu cầu an toàn. Hãy cho phép bộ nhớ phiên trước khi giao dịch.'); }
  if (!raw) return null;
  try {
    const operation = pendingSchema.parse(JSON.parse(raw));
    if (operation.userId !== userId) throw new Error('Owner mismatch');
    return operation;
  } catch {
    throw new UserActionError('Không đọc được yêu cầu đang lưu trong tab này. Hãy đối chiếu lịch sử giao dịch trước khi xử lý dữ liệu phiên; ứng dụng chưa gửi yêu cầu mới.');
  }
}

export function writePendingOperation(operation: PendingOperation) {
  const value = JSON.stringify(pendingSchema.parse(operation));
  try {
    sessionStorage.setItem(STORAGE_PREFIX + operation.userId, value);
    if (sessionStorage.getItem(STORAGE_PREFIX + operation.userId) !== value) throw new Error('Write failed');
  } catch { throw new UserActionError('Không lưu được yêu cầu an toàn. Chưa gửi giao dịch; hãy kiểm tra bộ nhớ trình duyệt.'); }
  notifyOperationChange();
}

export function clearPendingOperation(operation: PendingOperation) {
  // Never remove a different request, including one belonging to a later session.
  if (readPendingOperation(operation.userId)?.key !== operation.key) return;
  try { sessionStorage.removeItem(STORAGE_PREFIX + operation.userId); }
  catch { throw new UserActionError('Đã nhận kết quả nhưng chưa xóa được bản lưu. Tiếp tục yêu cầu cũ để kiểm tra lại an toàn.'); }
  notifyOperationChange();
}
