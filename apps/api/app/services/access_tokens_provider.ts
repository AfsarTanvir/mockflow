import type { Secret } from '@adonisjs/core/helpers';
import type { LucidModel } from '@adonisjs/lucid/types/model';
import { AccessToken, DbAccessTokensProvider } from '@adonisjs/auth/access_tokens';
import type { DbAccessTokensProviderOptions } from '@adonisjs/auth/types/access_tokens';

/** How old `last_used_at` may get before a request renews it. */
const REFRESH_MS = 5 * 60_000;

/**
 * Like the provider it extends, except that the secret and the end date are checked before anything
 * is written, and `last_used_at` is written once in a while instead of on every request.
 */
export class AccessTokensProvider<
  TokenableModel extends LucidModel,
> extends DbAccessTokensProvider<TokenableModel> {
  static forModel<TokenableModel extends LucidModel>(
    model: DbAccessTokensProviderOptions<TokenableModel>['tokenableModel'],
    options?: Omit<DbAccessTokensProviderOptions<TokenableModel>, 'tokenableModel'>
  ) {
    return new AccessTokensProvider({ tokenableModel: model, ...options });
  }

  async verify(value: Secret<string>): Promise<AccessToken | null> {
    const decoded = AccessToken.decode(this.prefix, value.release());
    if (!decoded) return null;

    const db = await this.getDb();
    const where = { id: decoded.identifier, type: this.type };
    const row = await db.query().from(this.table).where(where).first();
    if (!row) return null;

    const token = this.dbRowToAccessToken(row);
    if (!token.verify(decoded.secret) || token.isExpired()) return null;

    const stale = new Date(Date.now() - REFRESH_MS);
    if (!token.lastUsedAt || token.lastUsedAt < stale) {
      token.lastUsedAt = new Date();
      // Of several requests at once, only the first one writes.
      await db
        .from(this.table)
        .where(where)
        .where((q) => q.whereNull('last_used_at').orWhere('last_used_at', '<', stale))
        .update({ last_used_at: token.lastUsedAt });
    }
    return token;
  }
}
