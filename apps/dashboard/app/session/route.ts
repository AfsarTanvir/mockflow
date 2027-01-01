import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import {
  ADMIN_TOKEN,
  cookieOptions,
  endTokens,
  IMPERSONATED_NAME,
  isOwnRequest,
  refuse,
  TOKEN,
  WEEK,
} from '@/lib/session';

/** Keep a token the API just gave. */
export async function POST(request: NextRequest) {
  if (!isOwnRequest(request)) return refuse(403, 'Not allowed');
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  if (typeof body?.token !== 'string' || !/^[\w.-]+$/.test(body.token)) {
    return refuse(422, 'No token given');
  }

  const store = await cookies();
  store.set(TOKEN, body.token, cookieOptions(request, WEEK));
  store.delete(ADMIN_TOKEN);
  store.delete(IMPERSONATED_NAME);
  return new NextResponse(null, { status: 204 });
}

/** Sign out. */
export async function DELETE(request: NextRequest) {
  if (!isOwnRequest(request)) return refuse(403, 'Not allowed');
  await endTokens(TOKEN, ADMIN_TOKEN);
  const store = await cookies();
  for (const name of [TOKEN, ADMIN_TOKEN, IMPERSONATED_NAME]) store.delete(name);
  return new NextResponse(null, { status: 204 });
}
