import { validateHeaderName, validateHeaderValue } from 'node:http';

/**
 * Headers a mock can't set: they describe the connection or the exact bytes, which are ours. Recorded
 * responses (Postman) often carry them, and serving them would break the answer.
 */
const OURS = new Set([
  'connection',
  'content-encoding',
  'content-length',
  'keep-alive',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

/**
 * Mocks are written by users but come from the API's own address. These keep a browser that opens one
 * from treating it as part of the API: no guessing the type, and a page gets an origin of its own.
 */
const ALWAYS = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': 'sandbox',
};

/** Why Node would refuse to send this header, or null. */
export function headerProblem(name: string, value: string): string | null {
  try {
    validateHeaderName(name);
  } catch {
    return `"${name}" is not a valid header name`;
  }
  try {
    validateHeaderValue(name, value);
  } catch {
    return `The value of the "${name}" header has characters that can't be sent`;
  }
  return null;
}

/** The headers that can be sent as they are. */
export function sendableHeaders(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).filter(
      ([name, value]) => !OURS.has(name.toLowerCase()) && headerProblem(name, value) === null
    )
  );
}

/** What a mock answers with: the author's headers, then our own, which win whatever their capitals. */
export function mockHeaders(
  authored: Record<string, string>,
  own: Record<string, string>
): Record<string, string> {
  const ours = Object.entries({ ...own, ...ALWAYS }).map(([name, value]) => [
    name,
    // Scenario names and paths may be in any script; headers may not.
    headerProblem(name, value) ? encodeURIComponent(value) : value,
  ]);
  const taken = new Set(ours.map(([name]) => name.toLowerCase()));
  const theirs = Object.entries(sendableHeaders(authored))
    .filter(([name]) => !taken.has(name.toLowerCase()))
    .map(([name, value]) => [
      name,
      // A mock's cookies stay with the mocks: no other site on the same domain gets them.
      name.toLowerCase() === 'set-cookie' ? value.replace(/;\s*domain\s*=[^;]*/gi, '') : value,
    ]);
  return Object.fromEntries([...theirs, ...ours]);
}
