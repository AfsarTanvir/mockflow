import db from '@adonisjs/lucid/services/db';
import Endpoint from '#models/endpoint';
import { applyKeyset, type Keyset } from '#queries/pagination';
import { likeContains } from '#queries/like';
import type { TransactionClientContract } from '@adonisjs/lucid/types/database';

/** Data-access for `endpoints`. Pure reads + scoped writes; optional trx client. */

export function findById(id: string, client?: TransactionClientContract) {
  return Endpoint.find(id, { client });
}

export function listForProject(projectId: string, client?: TransactionClientContract) {
  return Endpoint.query({ client }).where('project_id', projectId).orderBy('created_at', 'asc');
}

export interface EndpointStatus {
  endpointId: string;
  activeScenario: { id: string; name: string } | null;
  lastHitAt: string | null;
  activeScheduledCalls: number;
}

/**
 * What each endpoint of a project is doing right now. Finding the last call reads one entry of
 * request_logs_endpoint_id_created_at_idx per endpoint, however many calls there are.
 */
export async function statusForProject(projectId: string): Promise<EndpointStatus[]> {
  const { rows } = await db.rawQuery(
    `SELECT e.id, s.id AS scenario_id, s.name AS scenario_name, l.created_at AS last_hit_at,
            (SELECT count(*)::int FROM scheduled_calls c
              WHERE c.endpoint_id = e.id AND c.is_active
                AND (c.mode = 'repeat' OR c.run_at > now())) AS scheduled
       FROM endpoints e
       LEFT JOIN endpoint_scenarios s ON s.endpoint_id = e.id AND s.is_active
       LEFT JOIN LATERAL (
         SELECT created_at FROM request_logs
          WHERE endpoint_id = e.id ORDER BY created_at DESC LIMIT 1) l ON true
      WHERE e.project_id = ?`,
    [projectId]
  );
  return rows.map(
    (r: {
      id: string;
      scenario_id: string | null;
      scenario_name: string;
      last_hit_at: Date | null;
      scheduled: number;
    }) => ({
      endpointId: r.id,
      activeScenario: r.scenario_id ? { id: r.scenario_id, name: r.scenario_name } : null,
      lastHitAt: r.last_hit_at?.toISOString() ?? null,
      activeScheduledCalls: r.scheduled,
    })
  );
}

/** What a row of the Endpoints page shows: no response body or headers, which can be large. */
const SUMMARY_COLUMNS = [
  'id',
  'project_id',
  'method',
  'path',
  'status_code',
  'delay_ms',
  'delay_max_ms',
  'is_active',
  'created_at',
  'updated_at',
].map((column) => `endpoints.${column}`);

/** The line a search looks in, as the page shows it: "GET /mock/shop/v1/users My shop". */
const SEARCH_LINE = `endpoints.method || ' /mock/' || projects.slug
  || case when projects.base_path = '/' then '' else coalesce(projects.base_path, '') end
  || endpoints.path || ' ' || projects.name`;

/**
 * One keyset page of the endpoints of several projects, newest first. Every word of
 * `search` has to be in the endpoint's method, mock path or project name.
 * Returns `limit + 1` rows; `cursorPage` trims the extra one.
 */
export function pageForProjects(
  projectIds: string[],
  keyset: Keyset,
  filters: { search?: string; method?: string } = {}
) {
  const query = Endpoint.query().whereIn('endpoints.project_id', projectIds);
  if (filters.method) query.where('endpoints.method', filters.method);
  const words = filters.search?.split(/\s+/).filter(Boolean) ?? [];
  if (words.length > 0) {
    query.join('projects', 'projects.id', 'endpoints.project_id');
    for (const word of words) query.whereRaw(`(${SEARCH_LINE}) ilike ?`, [likeContains(word)]);
  }
  applyKeyset(query, 'endpoints', keyset, SUMMARY_COLUMNS);
  return query;
}

/** How many endpoints each project has, and how many of them are switched on. */
export async function countByProject(projectIds: string[]) {
  const rows = await db
    .from('endpoints')
    .whereIn('project_id', projectIds)
    .groupBy('project_id')
    .select(
      'project_id',
      db.raw('count(*) as total'),
      db.raw('count(*) filter (where is_active) as active')
    );
  return rows.map((r) => ({
    projectId: r.project_id as string,
    total: Number(r.total),
    active: Number(r.active),
  }));
}

/** An existing endpoint with the same (method, path) in the project, optionally excluding one id. */
export function findConflict(
  projectId: string,
  method: string,
  path: string,
  excludeId?: string,
  client?: TransactionClientContract
) {
  const query = Endpoint.query({ client })
    .where('project_id', projectId)
    .where('method', method)
    .where('path', path);
  if (excludeId) {
    query.whereNot('id', excludeId);
  }
  return query.first();
}

/** What an import replaces in an endpoint that is there already. */
const IMPORTED = [
  'status_code',
  'response_body',
  'response_headers',
  'delay_ms',
  'delay_max_ms',
  'is_active',
  'updated_at',
];

/**
 * Write many endpoints in few statements. Where the project already has the method and path, that
 * endpoint is replaced or left alone. Returns how many were new and how many were replaced.
 */
export async function insertMany(
  endpoints: Endpoint[],
  onConflict: 'replace' | 'leave',
  client: TransactionClientContract
): Promise<{ created: number; replaced: number }> {
  const count = { created: 0, replaced: 0 };
  // Endpoints are listed in the order they were made, so no two get the same time.
  const start = Date.now();
  const rows = endpoints.map((e, i) => {
    const at = new Date(start + Math.floor(i / 1000)).toISOString();
    const time = at.replace('Z', `${String(i % 1000).padStart(3, '0')}Z`);
    return {
      project_id: e.projectId,
      method: e.method,
      path: e.path,
      status_code: e.statusCode,
      response_body: e.responseBody === null ? null : JSON.stringify(e.responseBody),
      response_headers: JSON.stringify(e.responseHeaders),
      delay_ms: e.delayMs,
      delay_max_ms: e.delayMaxMs,
      is_active: e.isActive,
      created_by: e.createdBy,
      created_at: time,
      updated_at: time,
    };
  });
  for (let i = 0; i < rows.length; i += 500) {
    const insert = client
      .insertQuery()
      .table('endpoints')
      .multiInsert(rows.slice(i, i + 500))
      .onConflict(['project_id', 'method', 'path']);
    // xmax is 0 in a row this statement made, and not in one it changed.
    const saved: { xmax: string }[] = await (
      onConflict === 'replace' ? insert.merge(IMPORTED) : insert.ignore()
    ).returning(['id', 'xmax']);
    for (const row of saved) count[row.xmax === '0' ? 'created' : 'replaced'] += 1;
  }
  return count;
}

/** Remove every endpoint for a project (used when restoring a version snapshot). */
export function deleteForProject(projectId: string, client?: TransactionClientContract) {
  return Endpoint.query({ client }).where('project_id', projectId).delete();
}
