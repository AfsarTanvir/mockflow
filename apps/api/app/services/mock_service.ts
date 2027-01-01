import { Exception } from '@adonisjs/core/exceptions';
import type { HttpContext } from '@adonisjs/core/http';
import env from '#start/env';
import RequestLog from '#models/request_log';
import * as ProjectQueries from '#queries/project_queries';
import * as AccessService from '#services/access_service';
import * as ScheduledCallService from '#services/scheduled_call_service';
import * as cache from '#services/cache_service';
import * as RateLimiter from '#services/rate_limiter';
import { cacheKeys } from '#services/cache_keys';
import { CACHE_TTL } from '#services/cache_service';
import {
  buildBlueprint,
  projectScope,
  scopeTags,
  type BlueprintEndpoint,
  type MockBlueprint,
} from '#services/mock_blueprint';
import { mockHeaders } from '#services/mock_headers';
import { pickScenario } from '#services/scenario_resolver';
import { stripBasePath } from '#services/base_path';
import { matchPath } from '#services/path_matcher';
import { evaluateBody } from '#services/faker_evaluator';

export interface MockResponse {
  statusCode: number;
  body: unknown;
  headers: Record<string, string>;
}

function pickDelay(min: number, max: number | null): number {
  if (max == null || max <= min) return min;
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const notFound = (slug: string) =>
  new Exception(`No project with slug "${slug}"`, { status: 404, code: 'E_PROJECT_NOT_FOUND' });

async function loadBlueprint(projectSlug: string) {
  // Resolve slug → projectId (cached; loader returns null when absent). The
  //    slug→id mapping is immutable for a project's lifetime, so it never needs
  //    invalidation except on delete.
  let slugTags: string[] = [];
  const projectId = await cache.remember<string | null>(
    cacheKeys.mockSlug(projectSlug),
    CACHE_TTL.mock,
    async () => {
      const p = await ProjectQueries.findBySlug(projectSlug);
      if (!p) return null;
      slugTags = scopeTags(await projectScope(p));
      return p.id;
    },
    // Briefly remember unknown slugs so bad/guessed slugs don't hit the DB every
    // time; known slugs are tagged with their project/team/company scope.
    { negativeTtl: 30, tags: () => slugTags }
  );
  if (!projectId) throw notFound(projectSlug);

  // Per-project blueprint (cached). The loader only runs on a miss, which we
  //    use to report cache hit/miss back to the client.
  let cacheStatus: 'hit' | 'miss' = 'hit';
  const blueprint = await cache.remember(
    cacheKeys.mockBlueprint(projectId),
    CACHE_TTL.mock,
    async () => {
      cacheStatus = 'miss';
      return buildBlueprint(projectId);
    },
    { tags: (bp) => (bp ? scopeTags(bp.scope) : []) }
  );
  if (!blueprint) throw notFound(projectSlug);
  return { blueprint, projectId, cacheStatus };
}

/** What browsers need to let any site read the answers, when the project's CORS setting is on. */
function corsHeaders({ settings }: MockBlueprint): Record<string, string> {
  if (!settings.cors) return {};
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': '*',
  };
}

/**
 * The question a browser asks before sending a request from another site. Only public projects with
 * CORS on get a yes; a private one answers like one that doesn't exist.
 */
export async function preflight(
  projectSlug: string,
  requestHeaders: string | undefined
): Promise<Record<string, string>> {
  const found = await loadBlueprint(projectSlug).catch((error) => {
    if (error instanceof Exception && error.status === 404) return null;
    throw error;
  });
  if (!found?.blueprint.isPublic || !found.blueprint.settings.cors) return {};
  return {
    ...corsHeaders(found.blueprint),
    // "*" doesn't cover Authorization, so the names asked for are sent back.
    ...(requestHeaders && { 'Access-Control-Allow-Headers': requestHeaders }),
    'Access-Control-Max-Age': '300',
  };
}

/** Counts a mock request. Too many: the seconds to wait, else null. */
export function overLimit(ip: string, projectSlug: string): number | null {
  const limits: [string, number][] = [
    [`mock:ip:${ip}`, env.get('MOCK_LIMIT_PER_IP', 600)],
    [`mock:project:${projectSlug}`, env.get('MOCK_LIMIT_PER_PROJECT', 3000)],
  ];
  for (const [key, max] of limits) {
    const wait = max > 0 ? RateLimiter.hit(key, max, 60_000) : null;
    if (wait !== null) return wait;
  }
  return null;
}

/**
 * Resolve a mock request to a concrete response. Reads are served from a cached
 * per-project "blueprint" (settings + active endpoints + scenarios + rules);
 * matching and scenario selection happen entirely in memory. Falls back to
 * Postgres transparently when the cache misses or Redis is unavailable.
 *
 * `now` is the request-start timestamp (ms) for the X-MockFlow-Elapsed header. `identify` says who
 * is asking; only private projects need to know.
 */
export async function resolveMock(
  projectSlug: string,
  method: string,
  incomingPath: string,
  request: HttpContext['request'],
  now: number,
  identify?: () => Promise<string | undefined>
): Promise<MockResponse> {
  // 0. Calls sent by the scheduler carry a per-schedule secret that unlocks that
  //    schedule's (possibly private) project. A secret no schedule has means the
  //    schedule was deleted but its scheduler job still fires: answer 410 and
  //    clean such jobs up in the background.
  let scheduledProjectId: string | null = null;
  const scheduleToken = request.header(ScheduledCallService.SCHEDULE_TOKEN_HEADER);
  if (scheduleToken) {
    scheduledProjectId = await ScheduledCallService.projectForToken(scheduleToken);
    if (!scheduledProjectId) {
      ScheduledCallService.reconcileSoon();
      throw new Exception('This scheduled call no longer exists', {
        status: 410,
        code: 'E_SCHEDULE_GONE',
      });
    }
  }

  // 1–2. The project behind the slug and everything its mocks need, both cached.
  const { blueprint, projectId, cacheStatus } = await loadBlueprint(projectSlug);

  // 3. Private projects: members (or this project's own scheduled calls) only.
  //    Return 404 (not 403) so existence stays hidden. isPublic lives in the
  //    blueprint, so it stays in sync on update.
  if (!blueprint.isPublic && scheduledProjectId !== projectId) {
    const userId = await identify?.();
    const project = userId ? await ProjectQueries.findById(projectId) : null;
    const role = project && userId ? await AccessService.resolveProjectRole(project, userId) : null;
    if (!role) throw notFound(projectSlug);
  }

  // 4. Match an active endpoint by method + path (in memory). Endpoint paths are
  //    relative to the project's base path, so strip it first; a request outside
  //    the base path can't match anything. (`?? ''`: blueprints cached before
  //    basePath was added behave as root until they expire.)
  const relativePath = stripBasePath(incomingPath, blueprint.basePath ?? '');
  let matched: BlueprintEndpoint | null = null;
  let pathParams: Record<string, string> = {};
  for (const endpoint of relativePath === null ? [] : blueprint.endpoints) {
    if (endpoint.method !== method) continue;
    const result = matchPath(endpoint.path, relativePath!);
    if (result) {
      matched = endpoint;
      pathParams = result;
      break;
    }
  }
  if (!matched) {
    const hint =
      relativePath === null ? ` (this project's endpoints live under "${blueprint.basePath}")` : '';
    return {
      statusCode: 404,
      body: { message: `No active ${method} endpoint matching "${incomingPath}"${hint}` },
      headers: corsHeaders(blueprint),
    };
  }

  // 5. Scenario selection (rule-based, then manual active, else endpoint default).
  const scenario = pickScenario(matched.scenarios, request);

  const statusCode = scenario?.statusCode ?? matched.statusCode;
  const responseBody = scenario?.responseBody ?? matched.responseBody;
  const responseHeaders = scenario?.responseHeaders ?? matched.responseHeaders;
  const delayMin = scenario?.delayMs ?? matched.delayMs;
  const delayMax = scenario?.delayMaxMs ?? matched.delayMaxMs;

  const finalDelay = pickDelay(delayMin, delayMax);
  if (finalDelay > 0) {
    await wait(finalDelay);
  }

  const elapsed = Date.now() - now;

  // project globals first; endpoint/scenario headers win on collision.
  const globalHeaders = blueprint.settings.global_headers ?? {};
  const own = corsHeaders(blueprint);
  own['X-MockFlow-Project'] = projectSlug;
  own['X-MockFlow-Endpoint'] = `${matched.method} ${matched.path}`;
  own['X-MockFlow-Delay'] = `${finalDelay}ms`;
  own['X-MockFlow-Elapsed'] = `${elapsed}ms`;
  own['X-MockFlow-Cache'] = cacheStatus;
  if (scenario) {
    own['X-MockFlow-Scenario'] = scenario.name;
  }

  const headers = mockHeaders({ ...globalHeaders, ...(responseHeaders ?? {}) }, own);
  const body = evaluateBody(responseBody, pathParams);

  if (blueprint.settings.log_requests) {
    RequestLog.create({
      projectId,
      endpointId: matched.id,
      method,
      path: incomingPath.slice(0, 500),
      statusCode,
      duration: elapsed,
    }).catch(() => {});
  }

  return { statusCode, body: body ?? {}, headers };
}
