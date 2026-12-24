import { z } from 'zod';

const registrationUsernameSchema = z.string()
  .min(3, 'Username tối thiểu 3 ký tự')
  .max(30, 'Username tối đa 30 ký tự')
  .regex(/^[a-z0-9_.]+$/, 'Chỉ dùng chữ thường không dấu, số, dấu gạch dưới (_) hoặc dấu chấm (.)');

export const registerSchema = z.object({
  familyName: z.string().trim().min(1, 'Họ là bắt buộc'),
  givenName: z.string().trim().min(1, 'Tên là bắt buộc'),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  username: registrationUsernameSchema,
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().min(1, 'Mật khẩu là bắt buộc'),
});

export const githubProfileSchema = registerSchema.pick({ familyName: true, givenName: true, username: true });
