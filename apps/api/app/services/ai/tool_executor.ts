import server from '@adonisjs/core/services/server';
import { findTool, type ToolDefinition } from '#services/ai/tools';

/**
 * Runs a tool by calling this server's own HTTP API with the user's token, so every
 * validator, role check and cache rule applies exactly as it does for the dashboard.
 *
 * The input comes from a model that may have read hostile text, so it never decides where
 * a request goes: ids must be UUIDs, and a mock call must still point inside its own
 * project after URL normalisation ("/mock/x/../../api/…" would be a hidden API call).
 */

const TIMEOUT_MS = 20_000;
/** About 4k tokens. The rest is cut, and the model is told so. */
export const MAX_RESULT_CHARS = 16_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9_-]*$/i;
/** The model may not set these on a mock call: identity, routing and framing headers. */
const BLOCKED_HEADERS =
  /^(authorization|cookie|host|connection|content-length|transfer-encoding|x-mockflow-.*|x-forwarded-.*)$/i;

export interface ToolContext {
  /** The caller's own `Authorization` header value. */
  authorization: string;
  signal?: AbortSignal;
}

export interface ToolResult {
  ok: boolean;
  content: string;
}

class ToolInputError extends Error {}

function origin(): string {
  const address = server.getNodeServer()?.address();
  if (!address || typeof address === 'string') throw new Error('The HTTP server is not listening');
  const host = ['0.0.0.0', '::'].includes(address.address) ? '127.0.0.1' : address.address;
  return `http://${host.includes(':') ? `[${host}]` : host}:${address.port}`;
}

function fillPath(path: string, input: Record<string, unknown>): string {
  return path.replace(/:(\w+)/g, (_match, name: string) => {
    const value = input[name];
    if (typeof value !== 'string' || !UUID.test(value)) {
      throw new ToolInputError(`${name} must be a UUID. Look it up with a list tool first.`);
    }
    return value;
  });
}

interface HttpCall {
  method: string;
  url: string;
  headers?: Headers;
  body?: unknown;
}

function apiCall(tool: ToolDefinition, input: Record<string, unknown>): HttpCall {
  const inPath = new Set([...tool.path.matchAll(/:(\w+)/g)].map((m) => m[1]!));
  const url = new URL(origin() + fillPath(tool.path, input));
  const known = Object.keys(tool.inputSchema.properties as object);
  const rest = Object.fromEntries(
    Object.entries(input).filter(
      ([key]) => known.includes(key) && !inPath.has(key) && !(key === 'search' && tool.searchIn)
    )
  );
  if (tool.method === 'GET') {
    for (const [key, value] of Object.entries(rest)) url.searchParams.set(key, String(value));
    return { method: 'GET', url: url.href };
  }
  return { method: tool.method, url: url.href, body: rest };
}

function mockCall(input: Record<string, unknown>): HttpCall {
  const { slug, method, path, requestHeaders, requestBody } = input;
  if (typeof slug !== 'string' || !SLUG.test(slug)) throw new ToolInputError('Invalid slug');
  if (typeof path !== 'string' || !path.startsWith('/')) {
    throw new ToolInputError('path must start with "/"');
  }
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(String(method))) {
    throw new ToolInputError('Invalid method');
  }
  const url = new URL(`${origin()}/mock/${slug}${path}`);
  if (url.origin !== origin() || !url.pathname.startsWith(`/mock/${slug}/`)) {
    throw new ToolInputError('path must stay inside the project');
  }
  const headers = new Headers();
  for (const [name, value] of Object.entries((requestHeaders ?? {}) as object)) {
    if (BLOCKED_HEADERS.test(name)) continue;
    try {
      headers.set(name, String(value));
    } catch {
      throw new ToolInputError(`Invalid request header "${name}"`);
    }
  }
  return {
    method: String(method),
    url: url.href,
    headers,
    ...(method !== 'GET' && requestBody !== undefined && { body: requestBody }),
  };
}

async function send(call: HttpCall, context: ToolContext): Promise<Response> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const headers = new Headers(call.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (call.body !== undefined) headers.set('Content-Type', 'application/json');
  headers.set('Authorization', context.authorization);
  return fetch(call.url, {
    method: call.method,
    headers,
    body: call.body === undefined ? undefined : JSON.stringify(call.body),
    // A mock can answer with a redirect to anywhere: show it, don't follow it.
    redirect: 'manual',
    signal: context.signal ? AbortSignal.any([context.signal, timeout]) : timeout,
  });
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Drop what the model doesn't need: unpicked fields, and credentials such as invite tokens. */
function slim(data: unknown, pick?: readonly string[]): unknown {
  if (!pick || data === null || typeof data !== 'object') return data;
  const only = (item: any) => Object.fromEntries(pick.map((key) => [key, item?.[key]]));
  return Array.isArray(data) ? data.map(only) : only(data);
}

function withoutInviteTokens(data: any): unknown {
  const bare = ({ token: _token, ...rest }: any) => rest;
  if (Array.isArray(data?.invites)) return { ...data, invites: data.invites.map(bare) };
  if (data?.invite?.token) return { ...data, invite: bare(data.invite) };
  return data;
}

function cap(text: string): string {
  if (text.length <= MAX_RESULT_CHARS) return text;
  // The cut can fall inside an emoji; half of one is not valid JSON for the providers.
  const kept = text.slice(0, MAX_RESULT_CHARS).replace(/[\uD800-\uDBFF]$/, '');
  return `${kept}\n[cut: ${text.length} characters in total]`;
}

/** Long lists are cut between rows, so that every row shown is complete. */
function capRows(rows: unknown[], canSearch: boolean): string {
  const kept: string[] = [];
  let size = 2;
  for (const row of rows) {
    const text = JSON.stringify(row);
    if (size + text.length + 1 > MAX_RESULT_CHARS) break;
    kept.push(text);
    size += text.length + 1;
  }
  if (kept.length === rows.length) return `[${kept.join(',')}]`;
  if (kept.length === 0) return cap(JSON.stringify(rows));
  const hint = canSearch ? ' Use `search` to find the others.' : '';
  return `[${kept.join(',')}]\n[first ${kept.length} of ${rows.length} rows.${hint}]`;
}

function searchRows(data: unknown, tool: ToolDefinition, search: unknown): unknown {
  if (!tool.searchIn || typeof search !== 'string' || !Array.isArray(data)) return data;
  // "GET /users" has to match too, so look at the fields as one line.
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return data.filter((row) => {
    const text = tool
      .searchIn!.map((field) => (field === 'project' ? row.project?.name : row[field]))
      .join(' ')
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export async function executeTool(
  name: string,
  input: Record<string, unknown>,
  context: ToolContext
): Promise<ToolResult> {
  const tool = findTool(name);
  if (!tool) return { ok: false, content: `There is no tool named "${name}".` };

  try {
    if (name === 'call_mock') {
      const response = await send(mockCall(input), context);
      const headers = [...response.headers].filter(([key]) =>
        /^(content-type|location|x-)/.test(key)
      );
      const body = parse(await response.text());
      // A 4xx/5xx from a mock is often exactly what was configured, so it isn't an error.
      return {
        ok: true,
        content: cap(
          JSON.stringify({ status: response.status, headers: Object.fromEntries(headers), body })
        ),
      };
    }

    const response = await send(apiCall(tool, input), context);
    const data = parse(await response.text());
    if (!response.ok) {
      const error = data as { message?: string; errors?: unknown };
      return {
        ok: false,
        content: cap(
          `HTTP ${response.status}: ${error?.message ?? JSON.stringify(error?.errors ?? data)}`
        ),
      };
    }
    const page = data as { data?: unknown; meta?: { nextCursor?: string | null } } | null;
    if (tool.pick && Array.isArray(page?.data)) {
      const rows = capRows(slim(page.data, tool.pick) as unknown[], true);
      // After a cut, the next page would skip the rows that were left out.
      const next = rows.includes('\n') ? null : page.meta?.nextCursor;
      return { ok: true, content: next ? `${rows}\n[there are more: cursor ${next}]` : rows };
    }
    const found = slim(searchRows(data, tool, input.search), tool.pick);
    return {
      ok: true,
      content: Array.isArray(found)
        ? capRows(found, !!tool.searchIn)
        : cap(JSON.stringify(withoutInviteTokens(found))),
    };
  } catch (error) {
    if (error instanceof ToolInputError) return { ok: false, content: error.message };
    if (context.signal?.aborted) return { ok: false, content: 'Stopped by the user.' };
    return { ok: false, content: 'MockFlow did not answer. The call may or may not have run.' };
  }
}

/**
 * What a call is about, in the user's words ("GET /users"), looked up on the server
 * rather than taken from the model. Something new has only the name it will get.
 * Undefined when it can't be read.
 */
export async function describeTarget(
  name: string,
  input: Record<string, unknown>,
  context: ToolContext
): Promise<string | undefined> {
  const target = findTool(name)?.target;
  if (!target) return typeof input.name === 'string' ? input.name.slice(0, 200) : undefined;
  try {
    const response = await send(
      { method: 'GET', url: origin() + fillPath(target.path, input) },
      context
    );
    if (!response.ok) return undefined;
    return target.label(await response.json(), input)?.slice(0, 200);
  } catch {
    return undefined;
  }
}
