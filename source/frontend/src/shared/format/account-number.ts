export const ACCOUNT_VISIBLE_DIGITS = 4;

export const maskAccountNumber = (n: string) => '*'.repeat(Math.max(0, n.length - ACCOUNT_VISIBLE_DIGITS)) + n.slice(-ACCOUNT_VISIBLE_DIGITS);
