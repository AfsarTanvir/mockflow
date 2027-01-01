import axios from 'axios';
import { API_URL } from '@/lib/api-url';

/**
 * Calls the API. The browser goes through our own `/api/*` (`app/api/[...path]`), which
 * adds the visitor's token; the server calls the API directly with the token from the cookie.
 */
const httpClient = axios.create({
  baseURL: typeof window === 'undefined' ? API_URL : '',
  headers: { 'Content-Type': 'application/json' },
});

httpClient.interceptors.request.use(async (config) => {
  if (typeof window === 'undefined') {
    const { cookies } = await import('next/headers');
    const token = (await cookies()).get('token')?.value;
    if (token) config.headers['Authorization'] = `Bearer ${token}`;
  }
  return config;
});

httpClient.interceptors.response.use(
  (res) => res,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.response?.data?.errors?.[0]?.message ||
      error.message ||
      'Something went wrong';
    return Promise.reject(new Error(message));
  }
);

export default httpClient;
