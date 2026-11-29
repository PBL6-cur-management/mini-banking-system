import type { Request } from 'express';
import type { AuthenticatedUser } from './authenticated-user';

const users = new WeakMap<Request, AuthenticatedUser>();

export const setRequestUser = (req: Request, user: AuthenticatedUser): void => void users.set(req, user);
export const getRequestUser = (req: Request): AuthenticatedUser | undefined => users.get(req);
