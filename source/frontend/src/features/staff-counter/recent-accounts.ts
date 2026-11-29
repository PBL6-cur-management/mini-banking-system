import type { AccountDto } from '../../api/account/types';

const STORAGE_KEY = 'minibank.staff.recentAccounts';
const MAX_RECENT = 6;

export interface RecentAccount { id: string; accountNumber: string; ownerName: string }

// Per-browser convenience only; storage may be unavailable, so every access is guarded.
export function readRecentAccounts(): RecentAccount[] {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as RecentAccount[]; } catch { return []; }
}

export function rememberAccount(account: AccountDto): void {
  const entry: RecentAccount = { id: account.id, accountNumber: account.accountNumber, ownerName: account.ownerName };
  const next = [entry, ...readRecentAccounts().filter((a) => a.id !== account.id)].slice(0, MAX_RECENT);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
}
