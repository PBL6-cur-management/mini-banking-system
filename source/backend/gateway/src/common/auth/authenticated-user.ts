export const Role = { CUSTOMER: 'CUSTOMER', STAFF: 'STAFF' } as const;
export type Role = (typeof Role)[keyof typeof Role];

export interface AuthenticatedUser {
  id: string;
  role: Role;
  name: string;
}

export interface AccessClaims {
  sub: string;
  role: string;
  name: string;
}

export function toAuthenticatedUser(claims: AccessClaims): AuthenticatedUser | null {
  if (!claims.sub || (claims.role !== Role.CUSTOMER && claims.role !== Role.STAFF)) return null;
  return { id: claims.sub, role: claims.role, name: claims.name ?? '' };
}
