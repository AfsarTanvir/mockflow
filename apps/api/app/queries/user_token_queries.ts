import { createHash, randomBytes } from 'node:crypto';
import { DateTime, type DurationLike } from 'luxon';
import UserToken from '#models/user_token';
import type { UserTokenType } from '#models/user_token';
import type { TransactionClientContract } from '@adonisjs/lucid/types/database';

/**
 * Data-access for `user_tokens` (email verification + password reset). Only a hash of each
 * token is stored, so that reading the table is not enough to use one.
 */

const hashed = (token: string) => createHash('sha256').update(token).digest('hex');

/** A new token for an emailed link, in place of the user's earlier ones. */
export async function issue(
  userId: string,
  type: UserTokenType,
  validFor: DurationLike
): Promise<string> {
  await deleteForUserAndType(userId, type);
  const token = randomBytes(32).toString('hex');
  const expiresAt = DateTime.now().plus(validFor);
  await UserToken.create({ userId, type, token: hashed(token), expiresAt });
  return token;
}

export function findByTokenAndType(
  token: string,
  type: UserTokenType,
  client?: TransactionClientContract
) {
  return UserToken.query({ client }).where('token', hashed(token)).where('type', type).first();
}

/** Remove all tokens of a type for a user (before issuing a fresh one). */
export function deleteForUserAndType(
  userId: string,
  type: UserTokenType,
  client?: TransactionClientContract
) {
  return UserToken.query({ client }).where('user_id', userId).where('type', type).delete();
}
