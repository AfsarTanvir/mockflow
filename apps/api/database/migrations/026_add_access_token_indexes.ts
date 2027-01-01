import { BaseSchema } from '@adonisjs/lucid/schema';

/** A user's sessions are looked up (and revoked) by user, and expired ones pruned by date. */
export default class extends BaseSchema {
  protected tableName = 'auth_access_tokens';

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.index(['tokenable_id'], 'auth_access_tokens_tokenable_id_idx');
      table.index(['expires_at'], 'auth_access_tokens_expires_at_idx');
    });
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['tokenable_id'], 'auth_access_tokens_tokenable_id_idx');
      table.dropIndex(['expires_at'], 'auth_access_tokens_expires_at_idx');
    });
  }
}
