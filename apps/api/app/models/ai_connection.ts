import { DateTime } from 'luxon';
import { BaseModel, column } from '@adonisjs/lucid/orm';
import type { ProviderId } from '#services/ai/providers';

export default class AiConnection extends BaseModel {
  @column({ isPrimary: true })
  declare id: string;

  @column({ serializeAs: null })
  declare userId: string;

  @column()
  declare provider: ProviderId;

  /** Encrypted. Never serialized; decrypt only to call the provider. */
  @column({ serializeAs: null })
  declare apiKey: string;

  /** Last 4 characters of the key, so the user can tell which one it is. */
  @column()
  declare keyHint: string;

  @column()
  declare model: string;

  /** The connection new messages use. At most one per user. */
  @column()
  declare isActive: boolean;

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime;

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime;
}
