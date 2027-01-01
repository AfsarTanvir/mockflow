import { sessionEndedPath } from './login-path';

let leaving = false;

/** The API no longer accepts the sign-in: go and sign in again, then come back to this page. */
export function sessionEnded(): void {
  if (leaving) return;
  leaving = true;
  const { pathname, search } = window.location;
  window.location.assign(sessionEndedPath(pathname + search));
}
