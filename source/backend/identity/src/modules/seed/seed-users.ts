import { Role } from '../../common/auth/user-context';

export const SEED_USERS = [
  { id: '00000000-0000-4000-8000-000000000001', email: 'staff@minibank.local', password: 'Staff@123', fullName: 'Lê Minh Quân', phone: '0900000001', role: Role.STAFF },
  { id: '00000000-0000-4000-8000-000000000002', email: 'an@minibank.local', password: 'Customer@123', fullName: 'Nguyễn Văn An', phone: '0900000002', role: Role.CUSTOMER },
  { id: '00000000-0000-4000-8000-000000000003', email: 'binh@minibank.local', password: 'Customer@123', fullName: 'Trần Thị Bình', phone: '0900000003', role: Role.CUSTOMER },
] as const;
