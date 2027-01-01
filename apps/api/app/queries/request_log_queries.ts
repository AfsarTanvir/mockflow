import db from '@adonisjs/lucid/services/db';
import RequestLog from '#models/request_log';
import { applyKeyset, type Keyset } from '#queries/pagination';
import type { TransactionClientContract } from '@adonisjs/lucid/types/database';

/** Data-access for `request_logs`. Pure reads; optional trx client. */

const TABLE = 'request_logs';

/**
 * One keyset page of a project's logs, newest first. Returns `limit + 1` rows —
 * the extra one is the `hasMore` probe that `cursorPage` trims.
 */
export function listForProject(
  projectId: string,
  keyset: Keyset,
  client?: TransactionClientContract
) {
  const query = RequestLog.query({ client }).where('project_id', projectId);
  applyKeyset(query, TABLE, keyset);
  return query;
}

/**
 * Requests, 4xx/5xx answers and summed duration per day, from the moments the days start (oldest
 * first). `day` is an index into them; quiet days have no row. The caller works out the moments,
 * because PostgreSQL doesn't know every time zone name a browser reports (Asia/Calcutta).
 */
export async function trafficByDay(projectIds: string[], dayStarts: Date[]) {
  const rows = await db
    .from(TABLE)
    .whereIn('project_id', projectIds)
    .where('created_at', '>=', dayStarts[0])
    .select(
      db.raw('width_bucket(created_at, ?::timestamptz[]) - 1 as day', [
        `{${dayStarts.map((d) => d.toISOString()).join(',')}}`,
      ]),
      db.raw('count(*) as requests'),
      db.raw('count(*) filter (where status_code >= 400) as errors'),
      db.raw('sum(duration) as duration_sum')
    )
    .groupByRaw('1');
  return rows.map((r) => ({
    day: Number(r.day),
    requests: Number(r.requests),
    errors: Number(r.errors),
    durationSum: Number(r.duration_sum),
  }));
}

/** The newest requests over several projects. */
export function latestForProjects(projectIds: string[], limit: number) {
  return RequestLog.query()
    .whereIn('project_id', projectIds)
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .limit(limit);
}
