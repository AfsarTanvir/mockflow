import httpClient from '@/http-client';

/** Sign in as this user for up to an hour. The admin's own sign-in is kept aside. */
export async function startImpersonation(userId: string): Promise<void> {
  await httpClient.post('/session/impersonation', { userId });
}

/** Back to the admin's own sign-in. */
export async function stopImpersonation(): Promise<void> {
  await httpClient.delete('/session/impersonation');
}

/** Name of the user currently being impersonated, or null. */
export function getImpersonatedName(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)impersonating=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}
