import { BaseSchema } from '@adonisjs/lucid/schema';

/** Uploaded pictures (2 MB at most), so that the API needs no disk of its own. */
export default class extends BaseSchema {
  protected tableName = 'stored_files';

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('name', 100).primary();
      table.binary('content').notNullable();
      table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(this.now());
    });
  }

  async down() {
    this.schema.dropTable(this.tableName);
  }
}
