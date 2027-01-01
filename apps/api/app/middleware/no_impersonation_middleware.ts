import type { HttpContext } from '@adonisjs/core/http';
import type { NextFn } from '@adonisjs/core/types/http';
import { IMPERSONATION_TOKEN_PREFIX } from '#services/admin_service';

/**
 * Keeps super-admins who impersonate a user away from what only that user may use: their
 * AI key (their money) and their chats. Runs after `auth`.
 */
export default class NoImpersonationMiddleware {
  async handle({ auth, response }: HttpContext, next: NextFn) {
    if (auth.user?.currentAccessToken?.name?.startsWith(IMPERSONATION_TOKEN_PREFIX)) {
      return response.forbidden({
        message: 'The AI assistant is not available while impersonating a user',
      });
    }
    return next();
  }
}
