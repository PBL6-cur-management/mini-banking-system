import { ApiRequestError, NetworkError } from '../../api/client';
import { UserActionError } from './UserActionError';

const MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: 'Dữ liệu không hợp lệ.',
  UNAUTHORIZED: 'Email hoặc mật khẩu không đúng.',
  SESSION_EXPIRED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  USER_DISABLED: 'Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ ngân hàng.',
  INVALID_PASSWORD: 'Mật khẩu hiện tại không đúng.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  NOT_FOUND: 'Không tìm thấy dữ liệu.',
  ALREADY_EXISTS: 'Dữ liệu đã tồn tại.',
  RATE_LIMITED: 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.',
  SERVICE_UNAVAILABLE: 'Dịch vụ đang tạm gián đoạn. Vui lòng thử lại sau.',
  NETWORK: 'Không kết nối được máy chủ. Kiểm tra mạng và thử lại.',
};
const FALLBACK = 'Đã có lỗi xảy ra. Vui lòng thử lại.';

/** Later plans register their own codes (account, transaction failure reasons). */
export function registerErrorMessages(extra: Record<string, string>): void {
  Object.assign(MESSAGES, extra);
}

export function describeError(error: unknown, overrides: Partial<Record<string, string>> = {}): string {
  if (error instanceof UserActionError) return error.message;
  if (error instanceof NetworkError) return MESSAGES.NETWORK;
  if (error instanceof ApiRequestError) return overrides[error.code] ?? MESSAGES[error.code] ?? FALLBACK;
  return FALLBACK;
}
