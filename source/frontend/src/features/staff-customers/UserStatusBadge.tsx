import type { UserStatus } from '../../api/identity/types';
import { Badge } from '../../shared/ui/Badge';

export function UserStatusBadge({ status }: { status: UserStatus }) {
  return status === 'ACTIVE' ? <Badge tone="success">Đang hoạt động</Badge> : <Badge tone="danger">Đã vô hiệu hóa</Badge>;
}
