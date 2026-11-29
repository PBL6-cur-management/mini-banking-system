import type { LucideIcon } from 'lucide-react';
import { ArrowLeftRight, Contact, Wallet } from 'lucide-react';
import { PATHS } from '../../app/paths';

export interface QuickAction {
  label: string;
  to: string;
  icon: LucideIcon;
}

export const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Chuyển tiền', to: PATHS.transfer, icon: ArrowLeftRight },
  { label: 'Tài khoản', to: PATHS.accounts, icon: Wallet },
  { label: 'Người nhận', to: PATHS.beneficiaries, icon: Contact },
];
