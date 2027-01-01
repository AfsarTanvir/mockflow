/** ioredis options from one address: `rediss://user:password@host:port/db` (rediss = TLS). */
export function parseRedisUrl(address: string) {
  const url = new URL(address);
  if (!/^rediss?:$/.test(url.protocol)) {
    throw new Error('REDIS_URL must start with redis:// or rediss://');
  }
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: decodeURIComponent(url.username) || undefined,
    password: decodeURIComponent(url.password),
    db: Number(url.pathname.slice(1) || 0),
    tls: url.protocol === 'rediss:' ? { servername: url.hostname } : undefined,
  };
}
