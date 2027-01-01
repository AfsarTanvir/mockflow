import { setTimeout as sleep } from 'node:timers/promises';
import db from '@adonisjs/lucid/services/db';
import * as cache from '#services/cache_service';

type Answer = 'up' | 'down';

/** Long enough for a hosted database to wake up. */
const TIMEOUT_MS = 8000;

const within = (check: Promise<boolean>): Promise<Answer> =>
  Promise.race([check.catch(() => false), sleep(TIMEOUT_MS, false, { ref: false })]).then((up) =>
    up ? 'up' : 'down'
  );

/** The API works without its cache (only slower), not without its database. */
export async function checkHealth(): Promise<{ ready: boolean; database: Answer; cache: Answer }> {
  const [database, redis] = await Promise.all([
    within(db.rawQuery('select 1').then(() => true)),
    within(cache.isConnected()),
  ]);
  return { ready: database === 'up', database, cache: redis };
}
