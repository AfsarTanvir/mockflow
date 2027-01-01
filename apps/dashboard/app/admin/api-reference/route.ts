import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * The reference of MockFlow's own API, for platform admins. The API hands the
 * document only to them; this route asks for it with the visitor's own token.
 */

// Runs where the sign-in token can be read, so the exact file is fixed: change
// the version and the hash together.
// curl -s <url> | openssl dgst -sha384 -binary | base64 -w0
const VIEWER =
  'https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0/dist/browser/standalone.js';
const VIEWER_HASH = 'sha384-xe2T/vWpnA8/GyHv6E94/qAF/Ajwj9UzVI2Q5fRon0voFzu5RRIIc+3+XDsFp5zB';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333';

const page = (config: object) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MockFlow API reference</title>
<link rel="icon" href="/icon.svg">
</head>
<body>
<div id="app"></div>
<script src="${VIEWER}" integrity="${VIEWER_HASH}" crossorigin="anonymous"></script>
<script>Scalar.createApiReference('#app', ${JSON.stringify(config).replaceAll('<', '\\u003c')});</script>
</body>
</html>`;

export async function GET(request: NextRequest) {
  const token = (await cookies()).get('token')?.value;
  if (!token) return NextResponse.redirect(new URL('/auth/login', request.url));

  const res = await fetch(`${API_URL}/api/docs.json`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  }).catch(() => null);
  if (res?.status === 401) return NextResponse.redirect(new URL('/auth/login', request.url));
  if (res?.status === 403) return NextResponse.redirect(new URL('/dashboard', request.url));
  if (!res?.ok) return new NextResponse('The API did not answer. Try again.', { status: 502 });

  const content = { ...(await res.json()), servers: [{ url: API_URL }] };
  const html = page({
    content,
    // Nothing about the API goes to the viewer's maker.
    telemetry: false,
    agent: { disabled: true },
    mcp: { disabled: true },
    hideClientButton: true,
    showDeveloperTools: 'never',
  });
  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
}
