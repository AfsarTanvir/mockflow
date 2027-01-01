import { Secret } from '@adonisjs/core/helpers';
import { defineConfig } from '@adonisjs/core/http';
import { trustedProxies } from '#services/trusted_proxies';
import env from '#start/env';

const inProduction = env.get('NODE_ENV') === 'production';

export const appKey = new Secret(env.get('APP_SECRET'));

export const http = defineConfig({
  generateRequestId: true,
  allowMethodSpoofing: false,
  useAsyncLocalStorage: false,
  // In production a reverse proxy is expected in front, on this machine or a private network.
  trustProxy: trustedProxies(
    env.get('TRUST_PROXY', inProduction ? 'loopback, linklocal, uniquelocal' : 'false')
  ),
  subdomainOffset: 2,
  cookie: {
    domain: '',
    path: '/',
    maxAge: '2h',
    httpOnly: true,
    secure: inProduction,
    sameSite: 'lax',
  },
});
