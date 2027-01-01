import db from '@adonisjs/lucid/services/db';
import Endpoint from '#models/endpoint';
import type { TransactionClientContract } from '@adonisjs/lucid/types/database';

/** Data-access for `endpoints`. Pure reads + scoped writes; optional trx client. */

export function findById(id: string, client?: TransactionClientContract) {
  return Endpoint.find(id, { client });
}

export function listForProject(projectId: string, client?: TransactionClientContract) {
  return Endpoint.query({ client }).where('project_id', projectId).orderBy('created_at', 'asc');
}

/** Endpoints of several projects, newest first (the dashboard's Endpoints page). */
export function listForProjects(projectIds: string[]) {
  return Endpoint.query().whereIn('project_id', projectIds).orderBy('created_at', 'desc');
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
