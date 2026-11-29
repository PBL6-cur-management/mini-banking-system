export const BILLERS_QUERY_KEY = ['billers'] as const;
export const SAVED_BILLS_QUERY_KEY = ['saved-bills'] as const;
export const BILLS_QUERY_KEY = ['bills'] as const;
export const MAX_SAVED_BILLS = 10;
export const PAYMENT_ERRORS = {
  BILL_NOT_FOUND: 'Không tìm thấy hóa đơn. Kiểm tra nhà cung cấp và mã khách hàng.',
  ALREADY_EXISTS: 'Mã khách hàng này đã có trong hóa đơn đã lưu.',
  LIMIT_EXCEEDED: 'Bạn chỉ có thể lưu tối đa 10 mã khách hàng. Xóa một mục trước khi lưu thêm.',
};
