import { BaseSchema } from '@adonisjs/lucid/schema';

/**
 * For the platform itself.
 *
 * - `impersonation_logs`: every time a platform admin signed in as someone else.
 * - `stored_files`: uploaded pictures (2 MB at most), so that the API needs no disk of its own.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('impersonation_logs', (table) => {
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

    this.schema.createTable('stored_files', (table) => {
      table.string('name', 100).primary();
      table.binary('content').notNullable();
      table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(this.now());
    });
  }

  async down() {
    this.schema.dropTable('stored_files');
    this.schema.dropTable('impersonation_logs');
  }
}
