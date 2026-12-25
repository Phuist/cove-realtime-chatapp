import axios, { type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../store/authStore';

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');
export const AUTH_API_URL = (import.meta.env.VITE_AUTH_API_URL || (import.meta.env.DEV ? API_URL : '/api')).replace(/\/$/, '');
type SessionRequest = InternalAxiosRequestConfig & { sessionVersion?: number; _retry?: boolean };
const publicAuthUrls = new Set([
  '/auth/login', '/auth/register', '/auth/refresh', '/auth/username-availability',
  '/auth/github/profile', '/auth/github/complete', '/auth/google/profile', '/auth/google/complete',
]);

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Attach Access Token
api.interceptors.request.use(
  (config) => {
    const { accessToken, sessionVersion } = useAuthStore.getState();
    const request = config as SessionRequest;
    if (request.url?.startsWith('/auth/')) request.baseURL = AUTH_API_URL;
    request.sessionVersion ??= sessionVersion;
    if (request.sessionVersion !== sessionVersion) throw new axios.CanceledError();
    if (accessToken && !publicAuthUrls.has(config.url ?? '')) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Handle Token Refresh
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as SessionRequest | undefined;
    const session = originalRequest?.sessionVersion;
    const isCurrentSession = () => session === useAuthStore.getState().sessionVersion;

    if (error.response?.status === 401 && originalRequest?.headers.has('Authorization') && !originalRequest._retry && isCurrentSession()) {
      originalRequest._retry = true;
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            if (!isCurrentSession()) throw error;
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      isRefreshing = true;

      try {
        const { data } = await axios.post(
          `${AUTH_API_URL}/auth/refresh`,
          {},
          { withCredentials: true }
        );

        const newAccessToken = data.data.accessToken;
        if (!isCurrentSession()) throw error;
        useAuthStore.getState().setAccessToken(newAccessToken);

        processQueue(null, newAccessToken);
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        if (isCurrentSession()) useAuthStore.getState().logout();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);
