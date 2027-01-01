import User from '#models/user';
import type { TransactionClientContract } from '@adonisjs/lucid/types/database';

/** Data-access for `users`. Pure reads; optional trx client. */

export function findById(id: string, client?: TransactionClientContract) {
  return User.find(id, { client });
}

/**
 * The user with this email address, whatever its case. New accounts are stored in lower case;
 * an older pair that differs only in case keeps both, and then the exact spelling decides.
 */
export async function findByEmail(email: string, client?: TransactionClientContract) {
  const exact = await User.findBy('email', email, { client });
  if (exact) return exact;
  return User.query({ client })
    .whereRaw('lower(email) = ?', [email.toLowerCase()])
    .orderBy('created_at', 'asc')
    .first();
}
