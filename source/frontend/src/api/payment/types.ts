export type BillerCategory = 'ELECTRICITY' | 'WATER' | 'INTERNET';
export type BillStatus = 'UNPAID' | 'PAID';
export interface BillerDto { code: string; name: string; category: BillerCategory }
export interface BillDto { billCode: string; period: string; amount: number; status: BillStatus; paidAt: string | null }
export interface BillLookupDto { billerCode: string; customerCode: string; customerName: string; bills: BillDto[] }
export interface SavedBillDto {
  id: string; billerCode: string; customerCode: string; customerName: string; nickname: string; unpaidCount: number; createdAt: string;
}
export interface CreateSavedBillRequest { billerCode: string; customerCode: string; nickname: string }
