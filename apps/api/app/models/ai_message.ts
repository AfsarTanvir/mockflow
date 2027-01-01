import { DateTime } from 'luxon';
import { BaseModel, column } from '@adonisjs/lucid/orm';
import type { ToolAccess } from '#services/ai/tools';

/**
 * pending  - waiting for the user's approval
 * running  - started; still "running" after the run ended means the outcome is unknown
 * done / error / rejected - finished, `result` is what the model is told
 */
export type ToolCallStatus = 'pending' | 'running' | 'done' | 'error' | 'rejected';

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  status: ToolCallStatus;
  /** From the tool list; lets the dashboard mark deletes and refresh after changes. */
  access?: ToolAccess;
  /** What the call is about ("GET /users"), looked up when approval is needed. */
  target?: string;
  /** What else the change does, for the approval card. */
  warning?: string;
  result?: string;
}

const json = {
  prepare: (value: unknown) => (value == null ? null : JSON.stringify(value)),
  consume: (value: string | null) => (value == null ? null : JSON.parse(value)),
};

export default class AiMessage extends BaseModel {
  @column({ isPrimary: true })
  declare id: string;

  @column({ serializeAs: null })
  declare conversationId: string;

  @column()
  declare role: 'user' | 'assistant';

  @column()
  declare content: string;

  @column(json)
  declare toolCalls: ToolCall[] | null;

  /** The provider's own message, replayed unchanged while `fingerprint` still matches. */
  @column({ ...json, serializeAs: null })
  declare providerData: unknown;

  @column({ serializeAs: null })
  declare fingerprint: string | null;

  @column()
  declare model: string | null;

  @column()
  declare inputTokens: number | null;

  @column()
  declare outputTokens: number | null;

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime;
}
