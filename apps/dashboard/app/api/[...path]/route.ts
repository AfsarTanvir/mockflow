import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { API_URL } from '@/lib/api-url';
import { isOwnRequest, refuse, TOKEN } from '@/lib/session';

/**
 * The browser's way to the API: same path, same answer, with the visitor's token added
 * here so that no script ever holds it. Answers are streamed (exports, the assistant's events).
 */

/** These answer with a token. Sign-in calls the API itself, see `services/auth`. */
const GIVES_TOKEN = /^\/api\/(auth\/(login|register|refresh)|admin\/impersonate\/.*)$/i;

/** As much as the API takes, for uploads. */
const MAX_BODY = 20 * 1024 * 1024;

const REQUEST_HEADERS = ['accept', 'content-type'];
const RESPONSE_HEADERS = [
  'cache-control',
  'content-disposition',
  'content-type',
  'retry-after',
  'x-accel-buffering',
];

function pick(from: Headers, names: string[]): Headers {
  const picked = new Headers();
  for (const name of names) {
    const value = from.get(name);
    if (value) picked.set(name, value);
  }
  return picked;
}

/** The path as the API's router reads it. */
function plainPath(pathname: string): string {
  try {
    return '/' + decodeURIComponent(pathname).split('/').filter(Boolean).join('/');
  } catch {
    return '';
  }
}

async function forward(request: NextRequest) {
  if (!isOwnRequest(request)) return refuse(403, 'Not allowed');
  const { pathname, search } = request.nextUrl;
  const path = plainPath(pathname);
  if (!path.startsWith('/api/') || GIVES_TOKEN.test(path)) return refuse(404, 'Not found');

  const headers = pick(request.headers, REQUEST_HEADERS);
  const token = (await cookies()).get(TOKEN)?.value;
  if (token) headers.set('authorization', `Bearer ${token}`);

  // Read first, not streamed: fetch throws away a 401 that answers a streamed body.
  const size = request.headers.get('content-length');
  // (A DELETE has no body, but shows one here, and comes without a size.)
  if (!size && request.headers.has('transfer-encoding')) {
    return refuse(411, 'The size of the request is missing');
  }
  if (Number(size) > MAX_BODY) return refuse(413, 'That is too large');
  const sent = request.body && (await request.arrayBuffer());
  const body = sent?.byteLength ? sent : undefined;

  const res = await fetch(API_URL + pathname + search, {
    method: request.method,
    headers,
    body,
    cache: 'no-store',
    redirect: 'manual',
    signal: request.signal,
  }).catch(() => null);
  if (!res) return refuse(502, "We couldn't reach the server. Try again in a moment.");

  const answer = pick(res.headers, RESPONSE_HEADERS);
  answer.set('x-content-type-options', 'nosniff');
  return new Response(res.body, { status: res.status, headers: answer });
}

export { forward as DELETE, forward as GET, forward as PATCH, forward as POST, forward as PUT };
