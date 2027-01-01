import db from '@adonisjs/lucid/services/db';
import { Exception } from '@adonisjs/core/exceptions';
import type { Infer } from '@vinejs/vine/types';
import Endpoint from '#models/endpoint';
import * as AccessService from '#services/access_service';
import * as cache from '#services/cache_service';
import * as EndpointQueries from '#queries/endpoint_queries';
import { parseOpenApiSpec, type ParsedEndpoint } from '#services/openapi_importer';
import { pathProblem } from '#services/path_matcher';
import { parsePostmanCollection } from '#services/postman_importer';
import { validateEndpointDelayRange } from '#validators/endpoint_validator';
import type { applyImportValidator } from '#validators/import_validator';

/** The most endpoints one file may bring. */
export const MAX_IMPORT = 1000;

export type ImportKind = 'openapi' | 'postman';
export type ApplyImportInput = Infer<typeof applyImportValidator>;

function parse(kind: ImportKind, raw: unknown) {
  return kind === 'openapi' ? parseOpenApiSpec(raw) : parsePostmanCollection(raw);
}

/** What can't become an endpoint is left out, with a warning that says why. */
function usable(endpoints: ParsedEndpoint[], warnings: string[]): ParsedEndpoint[] {
  const seen = new Set<string>();
  return endpoints.filter((ep) => {
    const key = `${ep.method} ${ep.path}`;
    const problem =
      ep.path.length > 500
        ? 'the path is longer than 500 characters'
        : !Number.isInteger(ep.statusCode) || ep.statusCode < 100 || ep.statusCode > 599
          ? `${ep.statusCode} is not a valid status code`
          : seen.has(key)
            ? 'it is in the file more than once, the first one is used'
            : pathProblem(ep.path);
    if (problem) warnings.push(`Skipped ${key.slice(0, 120)}: ${problem}`);
    else seen.add(key);
    return !problem;
  });
}

/**
 * Parse an uploaded spec and diff it against the project's endpoints.
 * Admin+ only. Does NOT write to the database.
 */
export async function preview(projectId: string, userId: string, raw: unknown, kind: ImportKind) {
  const { project } = await AccessService.assertProjectAccess(projectId, userId, 'admin');

  const result = parse(kind, raw);
  if ('error' in result) {
    throw new Exception(result.error, { status: 422, code: 'E_IMPORT_PARSE' });
  }

  const endpoints = usable(result.endpoints, result.warnings);
  if (endpoints.length > MAX_IMPORT) {
    throw new Exception(
      `The file has ${endpoints.length} endpoints. Import at most ${MAX_IMPORT} at a time.`,
      { status: 422, code: 'E_IMPORT_TOO_LARGE' }
    );
  }

  const existing = await EndpointQueries.listForProject(project.id);
  const existingMap = new Map(existing.map((e) => [`${e.method} ${e.path}`, e]));

  const conflicts = endpoints
    .filter((ep) => existingMap.has(`${ep.method} ${ep.path}`))
    .map((ep) => ({
      method: ep.method,
      path: ep.path,
      existingId: existingMap.get(`${ep.method} ${ep.path}`)!.id,
      incoming: ep,
    }));

  return { endpoints, conflicts, warnings: result.warnings };
}

/**
 * Apply a resolved import: insert new endpoints and overwrite/skip conflicts
 * per the supplied resolutions, atomically. Admin+ only.
 */
export async function apply(projectId: string, userId: string, data: ApplyImportInput) {
  const { project } = await AccessService.assertProjectAccess(projectId, userId, 'admin');

  for (const ep of data.endpoints) {
    const problem = validateEndpointDelayRange(ep.delayMs, ep.delayMaxMs);
    if (problem) {
      throw new Exception(`${ep.method} ${ep.path}: ${problem}`, {
        status: 422,
        code: 'E_DELAY_RANGE',
      });
    }
  }

  const existing = await EndpointQueries.listForProject(project.id);
  const existingMap = new Map(existing.map((e) => [`${e.method} ${e.path}`, e]));

  let created = 0;
  let overwritten = 0;
  let skipped = 0;

  await db.transaction(async (trx) => {
    for (const ep of data.endpoints) {
      const key = `${ep.method} ${ep.path}`;
      const existingEp = existingMap.get(key);

      if (existingEp) {
        const resolution = data.resolutions?.[key] ?? 'skip';
        if (resolution === 'overwrite') {
          existingEp.useTransaction(trx);
          existingEp.merge({
            statusCode: ep.statusCode,
            responseBody: ep.responseBody ?? null,
            responseHeaders: ep.responseHeaders ?? {},
            delayMs: ep.delayMs ?? 0,
            delayMaxMs: ep.delayMaxMs ?? null,
            isActive: ep.isActive ?? true,
          });
          await existingEp.save();
          overwritten++;
        } else {
          skipped++;
        }
      } else {
        await Endpoint.create(
          {
            projectId: project.id,
            method: ep.method,
            path: ep.path,
            statusCode: ep.statusCode,
            responseBody: ep.responseBody ?? null,
            responseHeaders: ep.responseHeaders ?? {},
            delayMs: ep.delayMs ?? 0,
            delayMaxMs: ep.delayMaxMs ?? null,
            isActive: ep.isActive ?? true,
            createdBy: userId,
          },
          { client: trx }
        );
        created++;
      }
    }
  });

  // Bulk endpoint changes → rebuild the project's mock blueprint.
  if (created > 0 || overwritten > 0) {
    await cache.invalidateMock(project.id);
  }

  return { created, overwritten, skipped, errors: [] as string[] };
}
