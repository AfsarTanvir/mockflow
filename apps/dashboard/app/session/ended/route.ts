import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { API_URL } from '@/lib/api-url';
import { loginPath, safeNext } from '@/lib/login-path';
import { ADMIN_TOKEN, cookieOptions, IMPERSONATED_NAME, TOKEN, WEEK } from '@/lib/session';

const go = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });

/**
 * Where pages send a visitor whose sign-in the API refused. Asks the API first, so a link to this
 * address can't sign anybody out.
 */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get('next'));
  const store = await cookies();
  const token = store.get(TOKEN)?.value;
  if (token) {
    const res = await fetch(`${API_URL}/api/auth/me`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }).catch(() => null);
    if (res?.status !== 401) return go(next);
  }

  // The hour as somebody else is over: the admin is themselves again.
  const own = store.get(ADMIN_TOKEN)?.value;
  store.delete(ADMIN_TOKEN);
  store.delete(IMPERSONATED_NAME);
  if (own) {
    store.set(TOKEN, own, cookieOptions(request, WEEK));
    return go('/admin');
  }
  store.delete(TOKEN);
  return go(loginPath(next));
}
