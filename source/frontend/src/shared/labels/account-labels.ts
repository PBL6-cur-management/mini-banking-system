import type { AccountStatus } from '../../api/account/types';
import type { BadgeTone } from '../ui/Badge';

export const ACCOUNT_STATUS_LABEL: Record<AccountStatus, string> = {
  ACTIVE: 'Đang hoạt động',
  FROZEN: 'Đang bị khóa',
  CLOSED: 'Đã đóng',
};

export const ACCOUNT_STATUS_TONE: Record<AccountStatus, BadgeTone> = {
  ACTIVE: 'success',
  FROZEN: 'warning',
  CLOSED: 'neutral',
};
