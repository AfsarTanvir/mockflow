import type { HttpContext } from '@adonisjs/core/http';
import type { NextFn } from '@adonisjs/core/types/http';
import { Exception } from '@adonisjs/core/exceptions';
import * as RateLimiter from '#services/rate_limiter';

interface ThrottleOptions {
  /** Max requests allowed per window. */
  max: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

/**
 * Limits a route (brute force, credential stuffing, mail floods). Counts per route, for the
 * signed-in user when it runs after `auth`, else for the client's IP.
 */
export default class ThrottleMiddleware {
  async handle(ctx: HttpContext, next: NextFn, { max, windowMs }: ThrottleOptions) {
    // The route's pattern, not the URL: another id in the path is not a fresh start.
    const who = ctx.auth.user?.id ?? ctx.request.ip();
    const retryAfter = RateLimiter.hit(
      `${who}:${ctx.request.method()}:${ctx.route!.pattern}`,
      max,
      windowMs
    );
    if (retryAfter !== null) {
      ctx.response.header('Retry-After', String(retryAfter));
      throw new Exception('Too many requests. Please try again later.', {
        status: 429,
        code: 'E_TOO_MANY_REQUESTS',
      });
    }
    return next();
  }
}
