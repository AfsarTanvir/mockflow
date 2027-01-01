import { DateTime } from 'luxon';
import { BaseModel, column } from '@adonisjs/lucid/orm';

export default class AiConversation extends BaseModel {
  @column({ isPrimary: true })
  declare id: string;

  @column({ serializeAs: null })
  declare userId: string;

  @column()
  declare title: string;

  /** Run edits without asking in this chat. Destructive calls always ask. */
  @column()
  declare autoApprove: boolean;

  /** A run is writing to this chat until then (see ai_queries.acquireLock). */
  @column.dateTime({ serializeAs: null })
  declare lockedUntil: DateTime | null;

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime;

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime;
}
