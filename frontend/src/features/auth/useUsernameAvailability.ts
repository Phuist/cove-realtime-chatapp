import { useEffect, useState } from 'react';
import { z } from 'zod';
import { checkUsernameAvailabilityApi } from './api';

export const usernameSchema = z.string()
  .min(3, 'Tên tài khoản cần ít nhất 3 ký tự')
  .max(30, 'Tên tài khoản tối đa 30 ký tự')
  .regex(/^[a-z0-9_.]+$/, 'Chỉ dùng chữ thường không dấu, số, dấu gạch dưới (_) hoặc dấu chấm (.)');

type Availability = { input: string; status: 'available' | 'taken' | 'unreachable' };
const messages = {
  available: 'Username hợp lệ',
  taken: 'Username đã tồn tại',
  unreachable: 'Chưa kiểm tra được',
};

export function useUsernameAvailability(input: string) {
  const [availability, setAvailability] = useState<Availability | null>(null);
  const parsed = usernameSchema.safeParse(input);
  const valid = parsed.success ? parsed.data : null;
  const status = availability?.input === input ? availability?.status : null;

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      let nextStatus: Availability['status'];
      try {
        nextStatus = await checkUsernameAvailabilityApi(valid, controller.signal) ? 'available' : 'taken';
      } catch {
        nextStatus = 'unreachable';
      }
      if (!controller.signal.aborted) {
        setAvailability((current) => current?.input === input && current.status === 'taken'
          ? current : { input, status: nextStatus });
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [input, valid]);

  return {
    status,
    message: valid ? (status ? messages[status] : 'Đang kiểm tra…') : '',
    error: input && !parsed.success ? parsed.error.issues[0]?.message : undefined,
    clear: () => setAvailability(null),
    markTaken: () => setAvailability({ input, status: 'taken' }),
  };
}
