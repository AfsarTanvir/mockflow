import { NextResponse, type NextRequest } from 'next/server';
import { loginPath, sessionEndedPath } from '@/lib/login-path';
import { PATH_HEADER } from '@/lib/require-user';
import { ADMIN_TOKEN, TOKEN } from '@/lib/session';

/** Pages for signed-in people: without a sign-in they aren't built at all. */
export function proxy(request: NextRequest) {
  const search = new URLSearchParams(request.nextUrl.search);
  search.delete('_rsc');
  const path = request.nextUrl.pathname + (search.size ? `?${search}` : '');

  if (!request.cookies.has(TOKEN)) {
    // An admin's own sign-in may still be there, after an hour as somebody else.
    const to = request.cookies.has(ADMIN_TOKEN) ? sessionEndedPath(path) : loginPath(path);
    return NextResponse.redirect(new URL(to, request.url));
  }
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, path);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/dashboard/:path*', '/companies/:path*', '/admin/:path*', '/onboarding'],
};
