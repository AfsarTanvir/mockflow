import { DateTime } from 'luxon';
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm';
import type { BelongsTo } from '@adonisjs/lucid/types/relations';
import Company from './company.js';

export default class CompanyInvite extends BaseModel {
  static table = 'company_invites';

  @column({ isPrimary: true })
  declare id: string;

  @column()
  declare companyId: string;

  @column()
  declare email: string;

  @column()
  declare role: 'admin' | 'member' | 'viewer';

  @column()
  declare token: string;

  @column()
  declare invitedBy: string | null;

  @column.dateTime()
  declare expiresAt: DateTime;

  @column.dateTime()
  declare acceptedAt: DateTime | null;

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime;

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime;

  @belongsTo(() => Company, { foreignKey: 'companyId' })
  declare company: BelongsTo<typeof Company>;
}
