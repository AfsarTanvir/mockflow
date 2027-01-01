import { Exception } from '@adonisjs/core/exceptions';
import encryption from '@adonisjs/core/services/encryption';
import db from '@adonisjs/lucid/services/db';
import AiConnection from '#models/ai_connection';
import * as AiQueries from '#queries/ai_queries';
import { PROVIDERS, type Provider, type ProviderId } from '#services/ai/providers';
import type { ProviderConfig } from '#services/ai/types';

/** A user's own API keys. A key is checked with its provider before it is stored. */

/** Ties the ciphertext to its owner: a row copied to another user can't be decrypted. */
const purpose = (userId: string) => `ai-key:${userId}`;

export function configFor(connection: AiConnection): ProviderConfig {
  const apiKey = encryption.decrypt<string>(connection.apiKey, purpose(connection.userId));
  const provider = PROVIDERS[connection.provider];
  if (!apiKey) {
    // APP_SECRET changed since the key was saved.
    throw new Exception(`Your ${provider.label} key can no longer be read. Add it again.`, {
      status: 422,
      code: 'E_AI_KEY_UNREADABLE',
    });
  }
  return { apiKey, baseUrl: provider.baseUrl() };
}

/**
 * Turn a provider/SDK error into something the user can act on. Never forwards a 401
 * as 401 (the dashboard would read it as "signed out"), and never repeats the key.
 */
export function describeProviderError(error: unknown, provider: Provider, apiKey?: string): string {
  const { label } = provider;
  const status = (error as { status?: unknown })?.status;
  const raw = error instanceof Error ? error.message : '';
  const detail = (apiKey ? raw.replaceAll(apiKey, '[key]') : raw).slice(0, 300);

  if (status === 401) return `${label} rejected the API key.`;
  if (status === 402) return `Your ${label} account is out of credit.`;
  if (status === 403) return `Your ${label} key isn't allowed to do this. Check its permissions.`;
  if (status === 404) return `${label} doesn't offer this model to your key. Pick another model.`;
  if (status === 429) return `${label} rate limit or quota reached. Try again in a moment.`;
  if (typeof status === 'number' && status >= 500) return `${label} has a problem right now.`;
  if (typeof status === 'number') {
    // Gemini answers 400, not 401, for a bad key.
    if (/api[ _]key/i.test(raw) && /invalid|not valid/i.test(raw)) {
      return `${label} rejected the API key.`;
    }
    return `${label} refused the request: ${detail}`;
  }
  return `Could not reach ${label}. Try again.`;
}

async function fetchModels(provider: Provider, config: ProviderConfig): Promise<string[]> {
  try {
    return await provider.adapter.listModels(config);
  } catch (error) {
    throw new Exception(describeProviderError(error, provider, config.apiKey), {
      status: 422,
      code: 'E_AI_PROVIDER',
    });
  }
}

async function findOwn(userId: string, id: string): Promise<AiConnection> {
  const connection = await AiQueries.findConnection(userId, id);
  if (!connection) {
    throw new Exception('Connection not found', { status: 404, code: 'E_AI_CONNECTION_NOT_FOUND' });
  }
  return connection;
}

export async function list(userId: string) {
  return {
    providers: Object.values(PROVIDERS).map(({ id, label }) => ({ id, label })),
    connections: await AiQueries.listConnections(userId),
  };
}

/** Add a provider, or replace its key. It becomes the active one. */
export async function save(userId: string, input: { provider: ProviderId; apiKey: string }) {
  const provider = PROVIDERS[input.provider];
  const models = await fetchModels(provider, {
    apiKey: input.apiKey,
    baseUrl: provider.baseUrl(),
  });

  const connection = await db.transaction(async (trx) => {
    const existing = await AiQueries.findConnectionByProvider(userId, provider.id, trx);
    const row = existing ?? new AiConnection().useTransaction(trx);
    const preferred = [existing?.model, provider.defaultModel].find((m) => m && models.includes(m));
    row.merge({
      userId,
      provider: provider.id,
      apiKey: encryption.encrypt(input.apiKey, { purpose: purpose(userId) }),
      keyHint: input.apiKey.slice(-4),
      model: preferred ?? models[0] ?? provider.defaultModel,
      isActive: true,
    });
    await row.save();
    await AiQueries.activateOnly(userId, row.id, trx);
    return row;
  });
  return { connection, models };
}

export async function update(
  userId: string,
  id: string,
  input: { model?: string; isActive?: true }
) {
  const connection = await findOwn(userId, id);
  if (input.model) {
    connection.model = input.model;
    await connection.save();
  }
  if (input.isActive) {
    await AiQueries.activateOnly(userId, connection.id);
    connection.isActive = true;
  }
  return connection;
}

/** Delete the key. If it was the active one, another connection takes over. */
export async function remove(userId: string, id: string): Promise<void> {
  const connection = await findOwn(userId, id);
  await connection.delete();
  if (connection.isActive) {
    const [next] = await AiQueries.listConnections(userId);
    if (next) await AiQueries.activateOnly(userId, next.id);
  }
}

export async function models(userId: string, id: string): Promise<string[]> {
  const connection = await findOwn(userId, id);
  return fetchModels(PROVIDERS[connection.provider], configFor(connection));
}
