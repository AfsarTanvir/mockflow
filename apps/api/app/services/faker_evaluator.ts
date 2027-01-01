import { createContext, Script } from 'node:vm';
import { faker } from '@faker-js/faker';

/**
 * One pass over both kinds of template, so a path parameter is only ever inserted: whatever a caller
 * puts in the URL is not evaluated.
 *
 * - {{param.name}}
 * - {{faker.category.method}} or {{faker.category.method(args)}}. Args are a JSON object/array or
 *   comma-separated primitives. Their length is bounded, or many unclosed "(" would take quadratic time.
 */
const TEMPLATE_RE =
  /\{\{(?:param\.(\w+)|faker\.([a-zA-Z]+)\.([a-zA-Z]+)(?:\(([^)]{0,1000})\))?)\}\}/g;

/**
 * Limits. Anyone can call a public mock, so one response must stay cheap whatever its author wrote.
 * Templates past the limits stay as they are.
 */
const MAX_CALLS = 5_000;
const MAX_OUTPUT = 2_000_000;
/** Most characters, words, items… one call may ask for. */
const MAX_AMOUNT = 1_000;
/** Some faker methods loop forever on an odd argument, so the whole body also has a time limit. */
const MAX_MS = 250;

/** Categories and methods where a number is a value (a price, a date), not an amount of work. */
const VALUE_CATEGORIES = new Set(['number', 'date', 'location', 'commerce', 'image', 'color']);
const VALUE_METHODS = new Set(['finance.amount']);
/** …except under these names, which are amounts everywhere (date.betweens({ count })). */
const AMOUNT_KEYS = new Set(['count', 'length']);

/**
 * `helpers` has template engines and pattern generators that run on their argument (helpers.fake once
 * allowed code execution, GHSA-qxc2-j82w-r537), so only its plain methods are available.
 */
const HELPERS = new Set([
  'arrayElement',
  'arrayElements',
  'weightedArrayElement',
  'shuffle',
  'objectKey',
  'objectValue',
  'objectEntry',
  'rangeToNumber',
  'replaceSymbols',
  'replaceCreditCardSymbols',
  'fromRegExp',
  'slugify',
]);

interface Budget {
  calls: number;
  output: number;
}

const clamp = (n: number) => Math.min(n, MAX_AMOUNT);

/** Limits every number in `value` that is an amount of work. */
function clampAmounts(value: unknown, isAmount: boolean): unknown {
  if (typeof value === 'number') return isAmount ? clamp(value) : value;
  if (Array.isArray(value)) return value.map((v) => clampAmounts(v, isAmount));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, clampAmounts(v, isAmount || AMOUNT_KEYS.has(k))])
    );
  }
  return value;
}

/** Repeat counts are part of the pattern: "[a-z]{8}". */
function patternIsSmall(pattern: unknown): boolean {
  return (
    typeof pattern === 'string' &&
    pattern.length <= 200 &&
    (pattern.match(/\d+/g) ?? []).reduce((sum, n) => sum + Number(n), 0) <= MAX_AMOUNT
  );
}

function parseFakerArgs(raw: string): unknown[] {
  const s = raw.trim();
  if (!s) return [];
  // JSON object or array
  if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
    try {
      return [JSON.parse(s)];
    } catch {
      return [];
    }
  }
  // Comma-separated primitives (numbers, booleans, quoted strings)
  return s.split(',').map((token) => {
    const t = token.trim().replace(/^['"]|['"]$/g, '');
    if (t === 'true') return true;
    if (t === 'false') return false;
    const n = Number(t);
    return Number.isNaN(n) ? t : n;
  });
}

/** The result of a faker call, or null when the template can't be evaluated. */
function callFaker(category: string, method: string, args: unknown[]): string | null {
  if (category === 'helpers' && !HELPERS.has(method)) return null;
  if (method in Object.prototype) return null;
  if (method === 'fromRegExp' && !patternIsSmall(args[0])) return null;
  const isAmount = !VALUE_CATEGORIES.has(category) && !VALUE_METHODS.has(`${category}.${method}`);
  try {
    const cat = (faker as unknown as Record<string, unknown>)[category];
    if (!cat || typeof cat !== 'object') return null;
    const fn = (cat as Record<string, unknown>)[method];
    if (typeof fn !== 'function') return null;
    // The plain helpers work on the author's own list, which is never longer than the template.
    const safe = category === 'helpers' ? args : (clampAmounts(args, isAmount) as unknown[]);
    const result = (fn as Function).apply(cat, safe);
    if (result === null || result === undefined) return '';
    // Dates are objects too, but JSON.stringify would wrap them in quotes
    // ("\"2026-…Z\"") inside the already-quoted JSON string value.
    if (result instanceof Date) return result.toISOString();
    if (typeof result === 'object') return JSON.stringify(result);
    return String(result);
  } catch {
    return null;
  }
}

function evaluateString(str: string, pathParams: Record<string, string>, budget: Budget): string {
  return str.replace(TEMPLATE_RE, (template, param, category, method, rawArgs = '') => {
    if (budget.calls <= 0 || budget.output <= 0) return template;
    budget.calls -= 1;
    const result =
      param !== undefined
        ? pathParams[param]
        : callFaker(category, method, parseFakerArgs(rawArgs));
    if (result === undefined) return template;
    if (result === null) return `{{faker.${category}.${method}}}`;
    budget.output -= result.length;
    return result;
  });
}

function walkValue(value: unknown, pathParams: Record<string, string>, budget: Budget): unknown {
  if (typeof value === 'string') return evaluateString(value, pathParams, budget);
  if (Array.isArray(value)) return value.map((v) => walkValue(v, pathParams, budget));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = walkValue(v, pathParams, budget);
    }
    return out;
  }
  return value;
}

const sandbox = createContext({ run: null as (() => unknown) | null });
const script = new Script('run()');

/** `run()`, or `fallback` when it takes too long. node:vm is the only way to stop a busy loop. */
function withTimeLimit(run: () => unknown, fallback: unknown): unknown {
  sandbox.run = run;
  try {
    return script.runInContext(sandbox, { timeout: MAX_MS });
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') return fallback;
    throw error;
  } finally {
    sandbox.run = null;
  }
}

/**
 * Recursively walks a response body and evaluates all template expressions.
 *
 * Supported templates:
 *   {{faker.person.fullName}}          — no-arg faker call
 *   {{faker.number.int({"min":1,"max":100})}}  — faker call with JSON args
 *   {{param.id}}                       — injected path parameter
 *
 * Non-string values (numbers, booleans, null) pass through unchanged.
 * Invalid faker calls, and those past the limits above, fall back to the original template string.
 */
export function evaluateBody(
  body: Record<string, unknown> | null,
  pathParams: Record<string, string>
): unknown {
  if (body === null) return null;
  return withTimeLimit(
    () => walkValue(body, pathParams, { calls: MAX_CALLS, output: MAX_OUTPUT }),
    body
  );
}
