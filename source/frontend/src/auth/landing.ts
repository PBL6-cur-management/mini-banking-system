import { PATHS } from '../app/paths';
import type { Role } from '../api/identity/types';

export const landingPathFor = (role: Role) => (role === 'STAFF' ? PATHS.staff.root : PATHS.home);
