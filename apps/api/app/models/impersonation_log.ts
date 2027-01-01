import { DateTime } from 'luxon';
import { BaseModel, column } from '@adonisjs/lucid/orm';

/** Who signed in as whom. Keeps the addresses, so it still reads well after an account is gone. */
export default class ImpersonationLog extends BaseModel {
  @column({ isPrimary: true })
  declare id: string;

  @column()
  declare adminId: string | null;

  @column()
  declare adminEmail: string;

  @column()
  declare targetId: string | null;

  @column()
  declare targetEmail: string;

  @column()
  declare ip: string;

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime;
}
