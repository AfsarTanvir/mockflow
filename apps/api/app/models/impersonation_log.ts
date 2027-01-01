import { DateTime } from 'luxon';
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm';
import type { BelongsTo } from '@adonisjs/lucid/types/relations';
import User from '#models/user';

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

  @belongsTo(() => User, { foreignKey: 'adminId' })
  declare admin: BelongsTo<typeof User>;

  @belongsTo(() => User, { foreignKey: 'targetId' })
  declare target: BelongsTo<typeof User>;
}
