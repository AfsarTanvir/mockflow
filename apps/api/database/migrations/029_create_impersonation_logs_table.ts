import { BaseSchema } from '@adonisjs/lucid/schema';

/** A record of every time a platform admin signed in as someone else. */
export default class extends BaseSchema {
  protected tableName = 'impersonation_logs';

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table.uuid('admin_id').nullable().references('id').inTable('users').onDelete('SET NULL');
      table.string('admin_email', 255).notNullable();
      table.uuid('target_id').nullable().references('id').inTable('users').onDelete('SET NULL');
      table.string('target_email', 255).notNullable();
      table.string('ip', 64).notNullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
    });
    this.schema.raw(
      'CREATE INDEX impersonation_logs_created_at_idx ON impersonation_logs (created_at)'
    );
  }

  async down() {
    this.schema.dropTable(this.tableName);
  }
}
