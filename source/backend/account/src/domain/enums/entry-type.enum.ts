export const EntryType = { DEBIT: 'DEBIT', CREDIT: 'CREDIT', DEPOSIT: 'DEPOSIT', WITHDRAWAL: 'WITHDRAWAL' } as const;
export type EntryType = (typeof EntryType)[keyof typeof EntryType];
