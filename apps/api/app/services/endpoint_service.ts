import { Exception } from '@adonisjs/core/exceptions';
import db from '@adonisjs/lucid/services/db';
import type { Infer } from '@vinejs/vine/types';
import Endpoint from '#models/endpoint';
import * as AccessService from '#services/access_service';
import * as cache from '#services/cache_service';
import * as ProjectService from '#services/project_service';
import * as ScheduledCallService from '#services/scheduled_call_service';
import * as EndpointQueries from '#queries/endpoint_queries';
import { cursorPage, resolveKeyset, type CursorInput } from '#queries/pagination';
import { validateEndpointDelayRange } from '#validators/endpoint_validator';
import type {
  createEndpointValidator,
  updateEndpointValidator,
} from '#validators/endpoint_validator';

export type CreateEndpointInput = Infer<typeof createEndpointValidator>;
export type UpdateEndpointInput = Infer<typeof updateEndpointValidator>;

/** List a project's endpoints. Any team member (viewer+). */
export async function listForProject(projectId: string, userId: string) {
  await AccessService.assertProjectAccess(projectId, userId, 'viewer');
  return EndpointQueries.listForProject(projectId);
}

/** Active scenario, last call and scheduled calls of every endpoint in a project. Viewer+. */
export async function statusForProject(projectId: string, userId: string) {
  await AccessService.assertProjectAccess(projectId, userId, 'viewer');
  return EndpointQueries.statusForProject(projectId);
}

/**
 * One page of the endpoints in the user's personal projects (the ones the dashboard's
 * Projects page lists), newest first, each with the project it belongs to.
 * Response bodies and headers are left out: read a single endpoint for those.
 */
export async function listForUser(
  userId: string,
  input: CursorInput & { search?: string; method?: string } = {}
) {
  // serialize() is untyped; these are the Project columns used below.
  type Row = { id: string; name: string; slug: string; basePath: string; userRole: string };
  const projects = (await ProjectService.listForUser(userId)) as Row[];
  const byId = new Map(projects.map((p) => [p.id, p]));
  const keyset = resolveKeyset(input);
  const endpoints = await EndpointQueries.pageForProjects([...byId.keys()], keyset, input);
  return cursorPage(endpoints, keyset, (e): Record<string, unknown> & { project: Row } => {
    const p = byId.get(e.projectId)!;
    return {
      ...e.serialize(),
      project: { id: p.id, name: p.name, slug: p.slug, basePath: p.basePath, userRole: p.userRole },
    };
  });
}

/** Create an endpoint. Member+. Rejects delay-range and (method, path) conflicts. */
export async function createEndpoint(
  projectId: string,
  userId: string,
  input: CreateEndpointInput
): Promise<Endpoint> {
  await AccessService.assertProjectAccess(projectId, userId, 'member');

  const delayError = validateEndpointDelayRange(input.delayMs, input.delayMaxMs);
  if (delayError) {
    throw new Exception(delayError, { status: 422, code: 'E_DELAY_RANGE' });
  }

  const conflict = await EndpointQueries.findConflict(projectId, input.method, input.path);
  if (conflict) {
    throw new Exception(`${input.method} ${input.path} already exists`, {
      status: 409,
      code: 'E_CONFLICT',
    });
  }

  const endpoint = await Endpoint.create({
    projectId,
    method: input.method,
    path: input.path,
    statusCode: input.statusCode ?? 200,
    responseBody: input.responseBody ?? null,
    responseHeaders: input.responseHeaders ?? {},
    delayMs: input.delayMs ?? 0,
    delayMaxMs: input.delayMaxMs ?? null,
    isActive: input.isActive ?? true,
    createdBy: userId,
  });
  await cache.invalidateMock(projectId);
  return endpoint;
}

/** A single endpoint. Any team member (viewer+). */
export async function getEndpoint(endpointId: string, userId: string): Promise<Endpoint> {
  const { endpoint } = await AccessService.assertEndpointAccess(endpointId, userId, 'viewer');
  return endpoint;
}

/** Update an endpoint. Member+. Re-checks delay range and (method, path) conflicts. */
export async function updateEndpoint(
  endpointId: string,
  userId: string,
  input: UpdateEndpointInput
): Promise<Endpoint> {
  const { endpoint } = await AccessService.assertEndpointAccess(endpointId, userId, 'member');

  const finalDelayMs = input.delayMs !== undefined ? input.delayMs : endpoint.delayMs;
  const finalDelayMaxMs = input.delayMaxMs !== undefined ? input.delayMaxMs : endpoint.delayMaxMs;
  const delayError = validateEndpointDelayRange(finalDelayMs, finalDelayMaxMs);
  if (delayError) {
    throw new Exception(delayError, { status: 422, code: 'E_DELAY_RANGE' });
  }

  const newMethod = input.method ?? endpoint.method;
  const newPath = input.path ?? endpoint.path;
  if (
    (input.method !== undefined || input.path !== undefined) &&
    (newMethod !== endpoint.method || newPath !== endpoint.path)
  ) {
    const conflict = await EndpointQueries.findConflict(
      endpoint.projectId,
      newMethod,
      newPath,
      endpoint.id
    );
    if (conflict) {
      throw new Exception(`${newMethod} ${newPath} already exists`, {
        status: 409,
        code: 'E_CONFLICT',
      });
    }
  }

  endpoint.merge({
    ...(input.method !== undefined && { method: input.method }),
    ...(input.path !== undefined && { path: input.path }),
    ...(input.statusCode !== undefined && { statusCode: input.statusCode }),
    ...(input.responseBody !== undefined && { responseBody: input.responseBody }),
    ...(input.responseHeaders !== undefined && { responseHeaders: input.responseHeaders }),
    ...(input.delayMs !== undefined && { delayMs: input.delayMs }),
    ...(input.delayMaxMs !== undefined && { delayMaxMs: input.delayMaxMs }),
    ...(input.isActive !== undefined && { isActive: input.isActive }),
  });
  await endpoint.save();
  await cache.invalidateMock(endpoint.projectId);

  return endpoint;
}

/** Delete an endpoint and its scheduled calls. Member+. */
export async function deleteEndpoint(endpointId: string, userId: string): Promise<void> {
  const { endpoint } = await AccessService.assertEndpointAccess(endpointId, userId, 'member');
  const jobIds = await db.transaction(async (trx) => {
    const ids = await ScheduledCallService.deleteForEndpoint(endpoint.id, trx);
    endpoint.useTransaction(trx);
    await endpoint.delete();
    return ids;
  });
  await cache.invalidateMock(endpoint.projectId);
  ScheduledCallService.dropJobsInBackground(jobIds);
}

/** Flip an endpoint's active flag. Member+. */
export async function toggleEndpoint(endpointId: string, userId: string): Promise<Endpoint> {
  const { endpoint } = await AccessService.assertEndpointAccess(endpointId, userId, 'member');
  endpoint.isActive = !endpoint.isActive;
  await endpoint.save();
  await cache.invalidateMock(endpoint.projectId);
  return endpoint;
}
