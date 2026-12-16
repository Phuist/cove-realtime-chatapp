import { isAxiosError } from 'axios';

export function getApiErrorMessage(error: unknown, fallback: string) {
  return (isAxiosError<{ message?: string }>(error) && error.response?.data?.message) || fallback;
}
