import { match, type MatchFunction } from 'path-to-regexp';

/**
 * Endpoint paths are patterns written by users and matched on every mock request, so they are limited
 * to forms that compile and can't take long to match: text, `:name` (with ?, * or +), and a few groups.
 */

/** Groups an endpoint path may use; what follows each one is checked too. */
const WILDCARD = String.raw`\(\.[*+]\)`;
/** Digits, letters or a set of them, repeated: "(\d+)", "([a-z-]+)", "(\d{4})". No set can hold "/" or ".". */
const SET = String.raw`\[(?:\w-\w|\w)+-?\]`;
const PART = String.raw`\((?:\\[dw]|${SET})(?:\+|\{\d{1,2}(?:,\d{1,2})?\})?\)(?=[/?.]|$)|\(\[\^/\]\+\)(?=[/?]|$)`;
const CHOICE = String.raw`\([\w-]+(?:\|[\w-]+)*\)`;
const GROUP = new RegExp(`(?:${WILDCARD}|${PART}|${CHOICE})(?![*+])`, 'g');
/** What can stand for several segments. Two of them are still quick to match. */
const OPEN_ENDED = new RegExp(`${WILDCARD}|:\\w+[*+]`, 'g');
const MAX_OPEN_ENDED = 2;
/** A longer request path matches nothing. */
const MAX_REQUEST_PATH = 2048;

/** Why this can't be an endpoint path, or null. */
export function pathProblem(path: string): string | null {
  const rest = path.replace(GROUP, '');
  if (/[{}]/.test(rest)) return 'Write path parameters as ":id", not "{id}"';
  if (/(^|\/)\*/.test(path)) return 'Use "/:rest*" to match any path, not "*"';
  if (/[()\\]/.test(rest)) {
    return 'The path has a group that is not supported. Use ":id", ":id(\\d+)" or "(.*)"';
  }
  if ((path.match(OPEN_ENDED) ?? []).length > MAX_OPEN_ENDED) {
    return `The path can have at most ${MAX_OPEN_ENDED} wildcards`;
  }
  try {
    match(path);
    return null;
  } catch (error) {
    return `The path is not valid: ${(error as Error).message}`;
  }
}

/** A request path may hold a stray "%"; the parameter then keeps the text as it came. */
function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

type Params = Record<string, string>;

// Compiled once per path; the oldest goes when full.
const MAX_CACHED = 5000;
const compiled = new Map<string, MatchFunction<Params> | null>();

function matcherFor(path: string): MatchFunction<Params> | null {
  let matcher = compiled.get(path);
  if (matcher === undefined) {
    // Paths saved before they were checked may not compile: such an endpoint matches nothing.
    matcher = pathProblem(path) ? null : match<Params>(path, { decode });
    if (compiled.size >= MAX_CACHED) compiled.delete(compiled.keys().next().value!);
    compiled.set(path, matcher);
  }
  return matcher;
}

/** The path parameters when the request path fits the endpoint path, else null. */
export function matchPath(endpointPath: string, requestPath: string): Params | null {
  if (requestPath.length > MAX_REQUEST_PATH) return null;
  const result = matcherFor(endpointPath)?.(requestPath);
  return result ? { ...result.params } : null;
}
