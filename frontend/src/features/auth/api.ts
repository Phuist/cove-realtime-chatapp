import { api } from '../../lib/axios';
import type { User } from '../../store/authStore';

export interface RegisterPayload {
  familyName: string;
  givenName: string;
  email: string;
  username: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: User;
  accessToken?: string;
}

export const checkUsernameAvailabilityApi = async (username: string, signal: AbortSignal) => {
  const response = await api.get<{ data: { available: boolean } }>('/auth/username-availability', {
    params: { username },
    signal,
    timeout: 5000,
  });
  return response.data.data.available;
};

export const registerApi = async (payload: RegisterPayload) => {
  const response = await api.post<{ data: AuthResponse; message: string }>(
    '/auth/register',
    payload
  );
  return response.data;
};

export const loginApi = async (payload: LoginPayload) => {
  const response = await api.post<{ data: AuthResponse; message: string }>(
    '/auth/login',
    payload
  );
  return response.data;
};

export const refreshApi = async () => {
  const response = await api.post<{ data: { accessToken: string; user: User } }>(
    '/auth/refresh'
  );
  return response.data;
};

export const logoutApi = async () => {
  const response = await api.post<{ message: string }>('/auth/logout');
  return response.data;
};

export const getMeApi = async () => {
  const response = await api.get<{ data: { user: User } }>('/auth/me');
  return response.data;
};

export type OAuthProvider = 'google' | 'github';
export const oauthLabels = { google: 'Google', github: 'GitHub' } as const;
export type OAuthProfile = Pick<RegisterPayload, 'email' | 'familyName' | 'givenName'>;

export const oauthProfileApi = async (provider: OAuthProvider, signal: AbortSignal) => {
  const response = await api.get<{ data: OAuthProfile }>(`/auth/${provider}/profile`, { signal });
  return response.data.data;
};

export const completeOAuthProfileApi = async (provider: OAuthProvider, profile: Pick<RegisterPayload, 'familyName' | 'givenName' | 'username'>) => {
  const response = await api.post<{ data: { accessToken: string; user: User } }>(`/auth/${provider}/complete`, profile);
  return response.data.data;
};

export const startOAuthLinkApi = async (provider: OAuthProvider, password: string) => {
  const response = await api.post<{ data: { url: string } }>(`/auth/${provider}/link`, { password });
  return response.data.data.url;
};
