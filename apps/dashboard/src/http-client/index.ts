import axios from 'axios';
import { API_URL } from '@/lib/api-url';
import { sessionEnded } from '@/lib/session-ended';
import { apiError } from './api-error';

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
    const { response, config } = error;
    // Sign-in and the like go straight to the API: there a 401 is about what was typed.
    if (response?.status === 401 && typeof window !== 'undefined' && !config?.baseURL) {
      sessionEnded();
    }
    return Promise.reject(apiError(response?.status ?? null, response?.data));
  }
);

export default httpClient;
