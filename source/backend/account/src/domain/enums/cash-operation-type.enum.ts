export const CashOperationType = { DEPOSIT: 'DEPOSIT', WITHDRAWAL: 'WITHDRAWAL' } as const;
export type CashOperationType = (typeof CashOperationType)[keyof typeof CashOperationType];
