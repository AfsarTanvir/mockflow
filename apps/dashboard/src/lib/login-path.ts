const LOGIN = '/auth/login';

/** A page of ours to go to after signing in. Anything else, such as another site, gives the default. */
export function safeNext(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next || !/^\/(?![/\\])/.test(next)) return fallback;
  // As the browser reads it: it drops tabs and line breaks, which could hide a second slash.
  const url = URL.canParse(next, 'http://own.invalid') && new URL(next, 'http://own.invalid');
  if (!url || url.host !== 'own.invalid') return fallback;
  return url.pathname + url.search + url.hash;
}

/** The sign-in page, coming back to `next` afterwards. */
export function loginPath(next?: string | null): string {
  const path = safeNext(next);
  return path === '/dashboard' ? LOGIN : `${LOGIN}?next=${encodeURIComponent(path)}`;
}

/** Clears a sign-in that ran out, then shows the sign-in page (`app/session/ended`). */
export function sessionEndedPath(next?: string | null): string {
  return `/session/ended?next=${encodeURIComponent(safeNext(next))}`;
}
