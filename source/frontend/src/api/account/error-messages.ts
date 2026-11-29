export const ACCOUNT_ERROR_MESSAGES: Record<string, string> = {
  ACCOUNT_NOT_FOUND: 'Không tìm thấy tài khoản.',
  ACCOUNT_LIMIT_REACHED: 'Bạn đã có tối đa 3 tài khoản đang hoạt động.',
  ACCOUNT_NOT_EMPTY: 'Tài khoản còn số dư hoặc khoản đang chờ xử lý.',
  ACCOUNT_FROZEN: 'Tài khoản đang bị khóa.',
  ACCOUNT_CLOSED: 'Tài khoản đã đóng.',
  INSUFFICIENT_FUNDS: 'Số dư khả dụng không đủ.',
  IDEMPOTENCY_CONFLICT: 'Yêu cầu trùng mã với một giao dịch khác. Vui lòng tạo lại.',
  ALREADY_EXISTS: 'Người nhận này đã có trong danh bạ.',
  LIMIT_EXCEEDED: 'Danh bạ đã đủ 20 người nhận.',
};
