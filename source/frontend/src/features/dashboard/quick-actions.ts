import type { LucideIcon } from 'lucide-react';
import { Contact, ChartNoAxesCombined, History, Wallet } from 'lucide-react';
import { PATHS } from '../../app/paths';

export interface QuickAction {
  label: string;
  to: string;
  icon: LucideIcon;
}

export const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Tài khoản', to: PATHS.accounts, icon: Wallet },
  { label: 'Người nhận', to: PATHS.beneficiaries, icon: Contact },
  { label: 'Lịch sử', to: PATHS.transactions, icon: History },
  { label: 'Báo cáo', to: PATHS.reports, icon: ChartNoAxesCombined },
];
