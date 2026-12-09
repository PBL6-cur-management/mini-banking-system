import { ServerCog, Activity, ArrowLeftRight, Banknote, ChartNoAxesCombined, Contact, History, LayoutDashboard, Receipt, UserRound, Users, Wallet, type LucideIcon } from 'lucide-react';
import { PATHS } from './paths';

// Later plans append entries.
export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

export const CUSTOMER_NAV: NavItem[] = [
  { label: 'Tổng quan', to: PATHS.home, icon: LayoutDashboard },
  { label: 'Chuyển tiền', to: PATHS.transfer, icon: ArrowLeftRight },
  { label: 'Hóa đơn', to: PATHS.bills, icon: Receipt },
  { label: 'Tài khoản', to: PATHS.accounts, icon: Wallet },
  { label: 'Người nhận', to: PATHS.beneficiaries, icon: Contact },
  { label: 'Lịch sử', to: PATHS.transactions, icon: History },
  { label: 'Báo cáo', to: PATHS.reports, icon: ChartNoAxesCombined },
  { label: 'Hồ sơ', to: PATHS.profile, icon: UserRound },
];

export const STAFF_NAV: NavItem[] = [
  { label: 'Khách hàng', to: PATHS.staff.customers, icon: Users },
  { label: 'Giao dịch quầy', to: PATHS.staff.counter, icon: Banknote },
  { label: 'Giám sát giao dịch', to: PATHS.staff.transactions, icon: Activity },
  { label: 'Giám sát SOA', to: PATHS.staff.soaOps, icon: ServerCog },
  { label: 'Báo cáo', to: PATHS.staff.reports, icon: ChartNoAxesCombined },
  { label: 'Hồ sơ', to: PATHS.staff.profile, icon: UserRound },
];
