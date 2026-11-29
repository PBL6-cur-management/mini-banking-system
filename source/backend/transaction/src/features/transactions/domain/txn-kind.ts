export const TxnKind = { TRANSFER: 'TRANSFER', BILL_PAYMENT: 'BILL_PAYMENT' } as const;
export type TxnKind = (typeof TxnKind)[keyof typeof TxnKind];
