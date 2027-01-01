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

/** Requests, 4xx/5xx answers and summed duration per calendar day of `zone`. Quiet days have no row. */
export async function trafficByDay(projectIds: string[], since: Date, zone: string) {
  const rows = await db
    .from(TABLE)
    .whereIn('project_id', projectIds)
    .where('created_at', '>=', since)
    .select(
      db.raw("to_char(created_at at time zone ?, 'YYYY-MM-DD') as date", [zone]),
      db.raw('count(*) as requests'),
      db.raw('count(*) filter (where status_code >= 400) as errors'),
      db.raw('sum(duration) as duration_sum')
    )
    .groupByRaw('1');
  return rows.map((r) => ({
    date: r.date as string,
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
