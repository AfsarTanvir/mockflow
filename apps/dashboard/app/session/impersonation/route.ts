import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { API_URL } from '@/lib/api-url';
import {
  ADMIN_TOKEN,
  cookieOptions,
  endTokens,
  HOUR,
  IMPERSONATED_NAME,
  isOwnRequest,
  refuse,
  TOKEN,
  WEEK,
} from '@/lib/session';

/** Sign an admin in as somebody else, keeping their own sign-in aside. */
export async function POST(request: NextRequest) {
  if (!isOwnRequest(request)) return refuse(403, 'Not allowed');
  const body = (await request.json().catch(() => null)) as { userId?: unknown } | null;
  const store = await cookies();
  const own = store.get(TOKEN)?.value;
  if (!own || typeof body?.userId !== 'string') return refuse(422, 'Nobody to sign in as');

  const res = await fetch(`${API_URL}/api/admin/impersonate/${encodeURIComponent(body.userId)}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${own}`,
      // For the admin's log. The last address is the one the host in front of us saw.
      'X-Visitor-Ip': request.headers.get('x-forwarded-for')?.split(',').pop()?.trim() ?? '',
    },
  }).catch(() => null);
  const result = await res?.json().catch(() => null);
  if (!res?.ok) {
    return refuse(res?.status ?? 502, result?.message ?? 'The API did not answer. Try again.');
  }

  store.set(ADMIN_TOKEN, own, cookieOptions(request, WEEK));
  store.set(TOKEN, result.token, cookieOptions(request, HOUR));
  store.set(IMPERSONATED_NAME, result.user.name, cookieOptions(request, HOUR, false));
  return new NextResponse(null, { status: 204 });
}

/** Back to the admin's own sign-in. */
export async function DELETE(request: NextRequest) {
  if (!isOwnRequest(request)) return refuse(403, 'Not allowed');
  const store = await cookies();
  const own = store.get(ADMIN_TOKEN)?.value;
  if (own) {
    await endTokens(TOKEN);
    store.set(TOKEN, own, cookieOptions(request, WEEK));
  }
  store.delete(ADMIN_TOKEN);
  store.delete(IMPERSONATED_NAME);
  return new NextResponse(null, { status: 204 });
}
