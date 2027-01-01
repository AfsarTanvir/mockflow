/** What the API answered when a call failed. `message` can be shown to the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    /** The HTTP status, or null when there was no answer. */
    readonly status: number | null = null,
    /** The API's name for the problem, such as `E_CONFLICT`. */
    readonly code: string | null = null
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Body = { message?: string; code?: string; errors?: { message?: string }[] } | null | undefined;

const NO_ANSWER = "We couldn't reach the server. Try again in a moment.";

export function apiError(status: number | null, body: Body): ApiError {
  const message = body?.message || body?.errors?.[0]?.message;
  return new ApiError(
    message || (status === null ? NO_ANSWER : 'Something went wrong'),
    status,
    body?.code ?? null
  );
}

export const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

/** The server didn't answer, or only the one in front of it did: trying again may help. */
export const isUnreachable = (error: unknown) =>
  error instanceof ApiError && (error.status === null || [502, 503, 504].includes(error.status));

/** For `.catch()`: null when the thing isn't there or isn't theirs, the error otherwise. */
export function orNull(error: unknown): null {
  if (error instanceof ApiError && [400, 403, 404].includes(error.status ?? 0)) return null;
  throw error;
}
