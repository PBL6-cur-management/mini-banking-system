import type { BillerCategory, BillStatus } from '../../api/payment/types';

export const BILLER_CATEGORY_LABEL: Record<BillerCategory, string> = { ELECTRICITY: 'Điện', WATER: 'Nước', INTERNET: 'Internet' };
export const BILL_STATUS_LABEL: Record<BillStatus, string> = { UNPAID: 'Chưa thanh toán', PAID: 'Đã thanh toán' };
export const BILLER_LABEL: Record<string, string> = { EVN: 'Điện EVN', WATER: 'Nước', VNPT: 'Internet VNPT' };
