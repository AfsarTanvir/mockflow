interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Counts per key in fixed windows. The state is this process's own: it protects a single instance and
 * resets on restart. For several instances, keep the counts in Redis instead.
 */
const buckets = new Map<string, Bucket>();
let lastSweep = 0;

/** Counts one more for the key. Over the limit: the seconds until it can try again, else null. */
export function hit(key: string, max: number, windowMs: number): number | null {
  const now = Date.now();
  sweep(now);

  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  return bucket.count > max ? Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) : null;
}

/** Forgets every count (tests). */
export function reset(): void {
  buckets.clear();
}

/** Drops the windows that ended, so the map can't grow without end. */
function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}
