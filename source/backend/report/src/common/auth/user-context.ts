import type { Request } from 'express';
import { isUUID } from 'class-validator';

export const USER_ID_HEADER = 'x-user-id';
export const USER_ROLE_HEADER = 'x-user-role';
export const USER_NAME_HEADER = 'x-user-name';

export const Role = { CUSTOMER: 'CUSTOMER', STAFF: 'STAFF' } as const;
export type Role = (typeof Role)[keyof typeof Role];

export interface UserContext {
  id: string;
  role: Role;
  name: string;
}

function isRole(value: string | undefined): value is Role {
  return value === Role.CUSTOMER || value === Role.STAFF;
}

// The Gateway percent-encodes the name: HTTP headers cannot carry Vietnamese characters.
export function readUserContext(req: Request): UserContext | null {
  const id = req.header(USER_ID_HEADER);
  const role = req.header(USER_ROLE_HEADER);
  if (!id || !isUUID(id) || !isRole(role)) return null;
  try {
    return { id, role, name: decodeURIComponent(req.header(USER_NAME_HEADER) ?? '') };
  } catch {
    return null;
  }
}

