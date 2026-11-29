import { api } from '../client';
import type { Page } from '../types';
import type {
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
  TokenPairDto,
  UserDto,
  UserStatus,
} from './types';

export const identityApi = {
  register: (body: RegisterRequest) => api.post<UserDto>('/auth/register', body, { auth: false }),
  login: (body: LoginRequest) => api.post<TokenPairDto>('/auth/login', body, { auth: false }),
  logout: (refreshToken: string) => api.post<void>('/auth/logout', { refreshToken }),
  me: () => api.get<UserDto>('/auth/me'),
  changePassword: (body: ChangePasswordRequest) => api.post<TokenPairDto>('/auth/change-password', body),
  updatePhone: (phone: string) => api.patch<UserDto>('/users/me', { phone }),
  searchUsers: (q: string, page: number) => api.get<Page<UserDto>>('/users', { q: q || undefined, page }),
  getUser: (id: string) => api.get<UserDto>(`/users/${id}`),
  setUserStatus: (id: string, status: UserStatus) => api.patch<UserDto>(`/users/${id}/status`, { status }),
};
