import { DateTime } from 'luxon';
import db from '@adonisjs/lucid/services/db';
import AiConnection from '#models/ai_connection';
import AiConversation from '#models/ai_conversation';
import AiMessage from '#models/ai_message';
import type { TransactionClientContract } from '@adonisjs/lucid/types/database';

/** Data-access for the AI assistant. Every lookup is scoped to the owning user. */

/* ---- connections ---- */

export function listConnections(userId: string) {
  return AiConnection.query().where('user_id', userId).orderBy('created_at', 'asc');
}

export function findConnection(userId: string, id: string) {
  return AiConnection.query().where('user_id', userId).where('id', id).first();
}

export function findActiveConnection(userId: string) {
  return AiConnection.query().where('user_id', userId).where('is_active', true).first();
}

export function findConnectionByProvider(
  userId: string,
  provider: string,
  client?: TransactionClientContract
) {
  return AiConnection.query({ client })
    .where('user_id', userId)
    .where('provider', provider)
    .first();
}

/** Make `id` the user's only active connection, in one statement. */
export async function activateOnly(userId: string, id: string, client?: TransactionClientContract) {
  await (client ?? db).rawQuery(
    'UPDATE ai_connections SET is_active = (id = ?) WHERE user_id = ?',
    [id, userId]
  );
}

/* ---- conversations ---- */

export function listConversations(userId: string, limit: number) {
  return AiConversation.query().where('user_id', userId).orderBy('updated_at', 'desc').limit(limit);
}

export function findConversation(userId: string, id: string) {
  return AiConversation.query().where('user_id', userId).where('id', id).first();
}

/** Atomically take the chat's run lock. False = another run holds it. */
export async function acquireLock(conversationId: string, seconds: number): Promise<boolean> {
  const now = DateTime.now();
  const rows = await db
    .from('ai_conversations')
    .where('id', conversationId)
    .where((q) => q.whereNull('locked_until').orWhere('locked_until', '<', now.toSQL()!))
    .update({ locked_until: now.plus({ seconds }).toSQL() }, ['id']);
  return rows.length > 0;
}

/** Push the lock's expiry forward while a run is still going. */
export async function extendLock(conversationId: string, seconds: number): Promise<void> {
  await db
    .from('ai_conversations')
    .where('id', conversationId)
    // A refresh that arrives after the run ended must not lock the chat again.
    .whereNotNull('locked_until')
    .update({ locked_until: DateTime.now().plus({ seconds }).toSQL() });
}

/** Release the lock and move the chat to the top of the list. */
export async function releaseLock(conversationId: string): Promise<void> {
  await db
    .from('ai_conversations')
    .where('id', conversationId)
    .update({ locked_until: null, updated_at: DateTime.now().toSQL() });
}

/* ---- messages ---- */

export function listMessages(conversationId: string) {
  return AiMessage.query().where('conversation_id', conversationId).orderBy('id', 'asc');
}
