import { BaseSchema } from '@adonisjs/lucid/schema';

/** People join a company by accepting an invite. Invites to projects and companies run out. */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('company_invites', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table
        .uuid('company_id')
        .notNullable()
        .references('id')
        .inTable('companies')
        .onDelete('CASCADE');
      table.string('email', 255).notNullable();
      table.enum('role', ['admin', 'member', 'viewer']).notNullable().defaultTo('member');
      table.string('token', 255).notNullable().unique();
      table.uuid('invited_by').nullable().references('id').inTable('users').onDelete('SET NULL');
      table.timestamp('expires_at', { useTz: true }).notNullable();
      table.timestamp('accepted_at', { useTz: true }).nullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
    });
    this.schema.raw(
      'CREATE UNIQUE INDEX company_invites_open_idx ON company_invites (company_id, lower(email)) WHERE accepted_at IS NULL'
    );
    this.schema.raw('CREATE INDEX company_invites_email_idx ON company_invites (lower(email))');

    // Invites that are open now get the full time from today.
    this.schema.alterTable('project_invites', (table) => {
      table
        .timestamp('expires_at', { useTz: true })
        .notNullable()
        .defaultTo(this.raw("now() + interval '14 days'"));
    });
  }

  async down() {
    this.schema.alterTable('project_invites', (table) => {
      table.dropColumn('expires_at');
    });
    this.schema.dropTable('company_invites');
  }
}
