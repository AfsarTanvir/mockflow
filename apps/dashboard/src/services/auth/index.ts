import httpClient from '@/http-client';
import { API_URL } from '@/lib/api-url';
import type { AuthResponse, User } from '@/types';
import type { LoginInput, RegisterInput } from '@/schema/auth';

/** Straight to the API: its limits for visitors who aren't signed in go by their address. */
const direct = { baseURL: API_URL };

/** Keep the token in a cookie that scripts can't read. */
export async function saveSession(token: string): Promise<void> {
  await httpClient.post('/session', { token });
}

export async function getAuthUser(): Promise<User> {
  const { data } = await httpClient.get<User>('/api/auth/me');
  return data;
}

export async function signIn(body: LoginInput): Promise<AuthResponse> {
  const { data } = await httpClient.post<AuthResponse>('/api/auth/login', body, direct);
  await saveSession(data.token);
  return data;
}

export async function signUp(body: Omit<RegisterInput, 'confirmPassword'>): Promise<AuthResponse> {
  const { data } = await httpClient.post<AuthResponse>('/api/auth/register', body, direct);
  await saveSession(data.token);
  return data;
}

export async function signOut(): Promise<void> {
  await httpClient.delete('/session');
}

export async function updateProfile(body: {
  name?: string;
  /** A URL sets an externally-hosted avatar; null clears it. */
  avatarUrl?: string | null;
  currentPassword?: string;
  newPassword?: string;
}): Promise<User> {
  const { data } = await httpClient.patch<User>('/api/auth/profile', body);
  return data;
}

/** Upload an image file as the user's avatar (multipart). */
export async function uploadUserAvatar(file: File): Promise<User> {
  const form = new FormData();
  form.append('avatar', file);
  const { data } = await httpClient.post<User>('/api/auth/avatar', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function verifyEmail(token: string): Promise<{ message: string }> {
  const { data } = await httpClient.post(
    `/api/auth/verify/${encodeURIComponent(token)}`,
    undefined,
    direct
  );
  return data;
}

export async function resendVerification(): Promise<{ message: string }> {
  const { data } = await httpClient.post('/api/auth/resend-verification');
  return data;
}

export async function forgotPassword(email: string): Promise<{ message: string }> {
  const { data } = await httpClient.post('/api/auth/forgot-password', { email }, direct);
  return data;
}

export async function resetPassword(
  token: string,
  newPassword: string
): Promise<{ message: string }> {
  const { data } = await httpClient.post(
    `/api/auth/reset-password/${encodeURIComponent(token)}`,
    { newPassword },
    direct
  );
  return data;
}
