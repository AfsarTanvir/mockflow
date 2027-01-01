import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { API_URL } from './api-url';

/**
 * The sign-in, kept in cookies that scripts can't read. Only the routes under
 * `app/session` write them, and `app/api/[...path]` passes the token on to the API.
 * Server only: client code uses `services/auth` and `lib/impersonation`.
 */
export const TOKEN = 'token';
/** The admin's own token, while they are signed in as somebody else. */
export const ADMIN_TOKEN = 'admin_token';
/** That somebody's name. Not secret: the banner reads it. */
export const IMPERSONATED_NAME = 'impersonating';

export const WEEK = 7 * 24 * 60 * 60;
export const HOUR = 60 * 60;

/**
 * Was this sent by one of our own pages? The browser adds the cookies to requests from
 * sites next door too, and mock responses are served from one (another port, or subdomain).
 */
export function isOwnRequest({ headers }: NextRequest): boolean {
  const site = headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  // Browsers leave that header out on plain http, except on localhost.
  const origin = headers.get('origin');
  const host = headers.get('x-forwarded-host') ?? headers.get('host');
  return !origin || (URL.canParse(origin) && new URL(origin).host === host);
}

export const refuse = (status: number, message: string) =>
  NextResponse.json({ message }, { status });

/** Cookie settings that match how the visitor reached us. */
export function cookieOptions(request: NextRequest, maxAge: number, httpOnly = true) {
  const protocol = request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol;
  return {
    path: '/',
    sameSite: 'lax',
    secure: protocol.startsWith('https'),
    httpOnly,
    maxAge,
  } as const;
}

/** End tokens at the API. Best effort: the cookies go in any case. */
export async function endTokens(...names: string[]): Promise<void> {
  const store = await cookies();
  const tokens = names.map((name) => store.get(name)?.value).filter(Boolean);
  await Promise.allSettled(
    tokens.map((token) =>
      fetch(`${API_URL}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      })
    )
  );
}
