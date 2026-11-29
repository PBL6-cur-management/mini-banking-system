import { z } from 'zod';
import { PASSWORD_MAX, PASSWORD_MIN, PHONE_PATTERN } from '../auth/auth.schemas';

export const phoneSchema = z.object({
  phone: z.string().regex(PHONE_PATTERN, 'Số điện thoại gồm 10 số, bắt đầu bằng 0'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại'),
    newPassword: z.string().min(PASSWORD_MIN, `Tối thiểu ${PASSWORD_MIN} ký tự`).max(PASSWORD_MAX),
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
  });

export type PhoneForm = z.infer<typeof phoneSchema>;
export type ChangePasswordForm = z.infer<typeof changePasswordSchema>;
