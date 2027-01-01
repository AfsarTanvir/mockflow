import { BaseSchema } from '@adonisjs/lucid/schema';

/**
 * Projects, who works on them, open invites and saved versions.
 *
 * A project is personal (`team_id` empty, `owner_id` owns it) or belongs to a company team
 * (`team_id` set); deleting a team deletes its projects.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('projects', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table.string('name', 100).notNullable();
      table.string('slug', 120).notNullable().unique();
      table.string('base_path', 255).defaultTo('/');
      table.uuid('owner_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      table.uuid('team_id').nullable().references('id').inTable('teams').onDelete('CASCADE');
      table.boolean('is_public').defaultTo(false);
      table.jsonb('settings').defaultTo(JSON.stringify({ cors: true, log_requests: false }));
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.index('team_id', 'projects_team_id_idx');
    });
    this.schema.raw('CREATE INDEX projects_owner_id_idx ON projects (owner_id)');

    this.schema.createTable('team_members', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table
        .uuid('project_id')
        .notNullable()
        .references('id')
        .inTable('projects')
        .onDelete('CASCADE');
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      table.enum('role', ['owner', 'admin', 'member', 'viewer']).defaultTo('member');
      table.timestamp('invited_at', { useTz: true }).notNullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.unique(['project_id', 'user_id']);
      // "My projects" looks people up without a project, which the unique index can't serve.
      table.index('user_id', 'team_members_user_id_idx');
    });

    this.schema.createTable('project_invites', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table
        .uuid('project_id')
        .notNullable()
        .references('id')
        .inTable('projects')
        .onDelete('CASCADE');
      table.string('email', 255).notNullable();
      table.enum('role', ['admin', 'member', 'viewer']).notNullable().defaultTo('member');
      table.string('token', 255).notNullable().unique();
      table.uuid('invited_by').nullable().references('id').inTable('users').onDelete('SET NULL');
      table
        .timestamp('expires_at', { useTz: true })
        .notNullable()
        .defaultTo(this.raw("now() + interval '14 days'"));
      table.timestamp('accepted_at', { useTz: true }).nullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
    });
    // One open invite per address and project.
    this.schema.raw(
      'CREATE UNIQUE INDEX project_invites_open_unique ON project_invites (project_id, lower(email)) WHERE accepted_at IS NULL'
    );
    this.schema.raw('CREATE INDEX project_invites_email_idx ON project_invites (lower(email))');
    this.schema.raw('CREATE INDEX project_invites_project_id_idx ON project_invites (project_id)');

    this.schema.createTable('version_history', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table
        .uuid('project_id')
        .notNullable()
        .references('id')
        .inTable('projects')
        .onDelete('CASCADE');
      table.jsonb('snapshot').notNullable();
      table.string('message', 500).nullable();
      table.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
      table.timestamp('created_at', { useTz: true }).notNullable();
    });
    // Pages continue after a (created_at, id) pair, so the index holds the whole sort key.
    this.schema.raw(
      'CREATE INDEX version_history_project_id_keyset_idx ON version_history (project_id, created_at DESC, id DESC)'
    );
  }

  async down() {
    this.schema.dropTable('version_history');
    this.schema.dropTable('project_invites');
    this.schema.dropTable('team_members');
    this.schema.dropTable('projects');
  }
}
