import { cache } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { isSignedOut } from '@/http-client/api-error';
import { getAuthUser } from '@/services/auth';
import { sessionEndedPath } from './login-path';

/** The header `proxy.ts` puts the page's own address in. */
export const PATH_HEADER = 'x-page-path';

/**
 * The signed-in user, for server components. Signed out: to the sign-in page and back. Any other
 * problem goes to the error page, so that a server that is down doesn't look like a lost sign-in.
 */
export const requireUser = cache(async () => {
  try {
    return await getAuthUser();
  } catch (error) {
    if (isSignedOut(error)) redirect(sessionEndedPath((await headers()).get(PATH_HEADER)));
    throw error;
  }
});
