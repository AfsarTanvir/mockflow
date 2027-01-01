import db from '@adonisjs/lucid/services/db';
import { DateTime } from 'luxon';
import env from '#start/env';

/** Rows nobody needs any more: old request logs, and logins, email links and invites that ran out. */
export async function prune(): Promise<{ requestLogs: number; tokens: number }> {
  const now = new Date();
  const [old, extra, logins, links, projectInvites, companyInvites] = [
    await pruneOldLogs(env.get('REQUEST_LOG_DAYS', 30)),
    await pruneExtraLogs(env.get('REQUEST_LOG_MAX_PER_PROJECT', 10_000)),
    await db.from('auth_access_tokens').where('expires_at', '<', now).delete(),
    await db.from('user_tokens').where('expires_at', '<', now).delete(),
    await db
      .from('project_invites')
      .whereNull('accepted_at')
      .where('expires_at', '<', now)
      .delete(),
    await db
      .from('company_invites')
      .whereNull('accepted_at')
      .where('expires_at', '<', now)
      .delete(),
  ];
  return {
    requestLogs: old + extra,
    tokens: [logins, links, projectInvites, companyInvites].reduce((n, d) => n + Number(d), 0),
  };
}

async function pruneOldLogs(days: number): Promise<number> {
  const before = DateTime.now().minus({ days }).toJSDate();
  return Number(await db.from('request_logs').where('created_at', '<', before).delete());
}

/** Keeps the newest `max` requests of each project. */
async function pruneExtraLogs(max: number): Promise<number> {
  const busy = await db
    .from('request_logs')
    .select('project_id')
    .groupBy('project_id')
    .havingRaw('count(*) > ?', [max]);
  let deleted = 0;
  for (const { project_id: projectId } of busy) {
    const extra = db
      .from('request_logs')
      .where('project_id', projectId)
      .orderBy('created_at', 'desc')
      .orderBy('id', 'desc')
      .offset(max)
      .select('id');
    deleted += Number(await db.from('request_logs').whereIn('id', extra).delete());
  }
  return deleted;
}
