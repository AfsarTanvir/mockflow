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

/** Active endpoints for a project filtered by HTTP method (mock matching). */
export function listActiveByMethod(
  projectId: string,
  method: string,
  client?: TransactionClientContract
) {
  return Endpoint.query({ client })
    .where('project_id', projectId)
    .where('is_active', true)
    .where('method', method);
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

/** Remove every endpoint for a project (used when restoring a version snapshot). */
export function deleteForProject(projectId: string, client?: TransactionClientContract) {
  return Endpoint.query({ client }).where('project_id', projectId).delete();
}
