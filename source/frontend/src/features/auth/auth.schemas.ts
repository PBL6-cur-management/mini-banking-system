import { z } from 'zod';

export const PHONE_PATTERN = /^0\d{9}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;
const EMAIL_MAX = 255;
const FULL_NAME_MAX = 100;

export const loginSchema = z.object({
  email: z.email('Email không hợp lệ'),
  password: z.string().min(1, 'Nhập mật khẩu'),
});

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(1, 'Nhập họ tên').max(FULL_NAME_MAX),
    email: z.email('Email không hợp lệ').max(EMAIL_MAX),
    phone: z.string().regex(PHONE_PATTERN, 'Số điện thoại gồm 10 số, bắt đầu bằng 0'),
    password: z.string().min(PASSWORD_MIN, `Tối thiểu ${PASSWORD_MIN} ký tự`).max(PASSWORD_MAX),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu nhập lại không khớp',
  });

export type LoginForm = z.infer<typeof loginSchema>;
export type RegisterForm = z.infer<typeof registerSchema>;
