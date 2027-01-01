import env from '#start/env';
import { parseRedisUrl } from '#services/redis_url';
import { defineConfig } from '@adonisjs/redis';
import { InferConnections } from '@adonisjs/redis/types';

/**
 * Redis is used purely as a cache (see #services/cache_service). We intentionally
 * do NOT set ioredis `keyPrefix` here: the cache service owns a single
 * `mockflow:cache:` root prefix and applies it manually, because ioredis does
 * not prepend keyPrefix to SCAN's MATCH pattern but DOES to DEL/UNLINK — which
 * double-prefixes when you scan-then-delete. Owning the prefix keeps scan +
 * prefix-delete (section clears, flush-all) correct and predictable.
 */
const url = env.get('NODE_ENV') === 'test' ? undefined : env.get('REDIS_URL');

const redisConfig = defineConfig({
  connection: 'main',

  connections: {
    main: {
      ...(url
        ? parseRedisUrl(url)
        : {
            host: env.get('REDIS_HOST', '127.0.0.1'),
            port: env.get('REDIS_PORT', 6379),
            password: env.get('REDIS_PASSWORD', ''),
            db: 0,
          }),
      keyPrefix: '',
      // The protocol every Redis and hosted look-alike speaks. Nothing here needs version 3.
      protocol: 2,
      // Fail fast when Redis is unreachable so the cache degrades to "miss"
      // instead of hanging the request: don't queue commands while offline, and
      // give up a command after one retry. The cache service catches the error
      // and falls back to Postgres.
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 5000,
      // A connection can also go silent without closing. Then a command fails after a
      // second (and the request goes on without the cache), and the connection is replaced.
      commandTimeout: 1000,
      socketTimeout: 3000,
      // Keep trying, at most every ten seconds: a hosted Redis drops idle
      // connections, and after an outage the cache has to come back by itself.
      retryStrategy(times) {
        return Math.min(times * 50, 10_000);
      },
    },
  },
});

export default redisConfig;

declare module '@adonisjs/redis/types' {
  export interface RedisConnections extends InferConnections<typeof redisConfig> {}
}
