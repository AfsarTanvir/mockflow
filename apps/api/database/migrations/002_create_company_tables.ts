import { BaseSchema } from '@adonisjs/lucid/schema';

/**
 * Companies, the people in them (profiles), their teams and open invites.
 *
 * The `*_metadata` tables keep details and counters (`total_*`) out of the rows that are read on
 * every request.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('companies', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table.string('name', 120).notNullable();
      table.string('slug', 80).notNullable();
      table
        .enum('visibility', ['private', 'protected', 'public'])
        .notNullable()
        .defaultTo('private');
      table.string('logo_url', 500).nullable();
      table.string('avatar_url', 500).nullable();
      table
        .uuid('owner_user_id')
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT');
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.unique(['slug']);
    });
    this.schema.raw('CREATE INDEX companies_owner_user_id_idx ON companies (owner_user_id)');
    this.schema.raw(
      `CREATE INDEX companies_visibility_idx ON companies (visibility) WHERE visibility IN ('protected', 'public')`
    );

    this.schema.createTable('company_metadata', (table) => {
      table.uuid('company_id').primary().references('id').inTable('companies').onDelete('CASCADE');
      table.text('description').nullable();
      table.string('website', 255).nullable();
      table.string('industry', 80).nullable();
      table.string('size_bucket', 20).nullable();
      table.string('billing_email', 255).nullable();
      table.jsonb('billing_address').nullable();
      table.jsonb('settings').notNullable().defaultTo('{}');
      table.integer('total_member').notNullable().defaultTo(0);
      table.integer('total_team').notNullable().defaultTo(0);
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
    });

    this.schema.createTable('profiles', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      table
        .uuid('company_id')
        .notNullable()
        .references('id')
        .inTable('companies')
        .onDelete('CASCADE');
      table.string('display_name', 120).notNullable();
      table.string('avatar_url', 500).nullable();
      table.enum('role', ['owner', 'admin', 'member', 'viewer']).notNullable().defaultTo('member');
      table.enum('status', ['active', 'suspended', 'inactive']).notNullable().defaultTo('active');
      table
        .enum('visibility', ['public', 'company_member_only'])
        .notNullable()
        .defaultTo('company_member_only');
      table.timestamp('joined_at', { useTz: true }).nullable();
      table.timestamp('left_at', { useTz: true }).nullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.unique(['user_id', 'company_id']);
    });
    this.schema.raw('CREATE INDEX profiles_company_status_idx ON profiles (company_id, status)');
    this.schema.raw(
      `CREATE INDEX profiles_public_visibility_idx ON profiles (visibility) WHERE visibility = 'public'`
    );
    // A company has exactly one owner.
    this.schema.raw(
      `CREATE UNIQUE INDEX profiles_one_owner_per_company_idx ON profiles (company_id) WHERE role = 'owner'`
    );

    this.schema.createTable('profile_metadata', (table) => {
      table.uuid('profile_id').primary().references('id').inTable('profiles').onDelete('CASCADE');
      table.string('job_title', 120).nullable();
      table.string('department', 80).nullable();
      table.string('phone', 40).nullable();
      table.text('bio').nullable();
      table.jsonb('links').notNullable().defaultTo('[]');
      table.jsonb('preferences').notNullable().defaultTo('{}');
      table.timestamp('last_active_at', { useTz: true }).nullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
    });

    this.schema.createTable('teams', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table
        .uuid('company_id')
        .notNullable()
        .references('id')
        .inTable('companies')
        .onDelete('CASCADE');
      table.string('name', 120).notNullable();
      table.string('slug', 80).notNullable();
      table.text('description').nullable();
      table
        .enum('visibility', ['private', 'company_member_only', 'public'])
        .notNullable()
        .defaultTo('private');
      table
        .uuid('created_by_profile_id')
        .nullable()
        .references('id')
        .inTable('profiles')
        .onDelete('SET NULL');
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.unique(['company_id', 'slug']);
      table.index('created_by_profile_id', 'teams_created_by_profile_id_idx');
    });

    this.schema.createTable('team_metadata', (table) => {
      table.uuid('team_id').primary().references('id').inTable('teams').onDelete('CASCADE');
      table.string('avatar_url', 500).nullable();
      table.string('color', 20).nullable();
      table.jsonb('external_links').notNullable().defaultTo('[]');
      table.jsonb('settings').notNullable().defaultTo('{}');
      table.integer('total_member').notNullable().defaultTo(0);
      table.integer('total_project').notNullable().defaultTo(0);
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
    });

    this.schema.createTable('team_memberships', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table.uuid('team_id').notNullable().references('id').inTable('teams').onDelete('CASCADE');
      table
        .uuid('profile_id')
        .notNullable()
        .references('id')
        .inTable('profiles')
        .onDelete('CASCADE');
      table.enum('role', ['admin', 'member']).notNullable().defaultTo('member');
      table.timestamp('joined_at', { useTz: true }).notNullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.unique(['team_id', 'profile_id']);
    });
    this.schema.raw(
      'CREATE INDEX team_memberships_profile_id_idx ON team_memberships (profile_id)'
    );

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
    // One open invite per address and company.
    this.schema.raw(
      'CREATE UNIQUE INDEX company_invites_open_idx ON company_invites (company_id, lower(email)) WHERE accepted_at IS NULL'
    );
    this.schema.raw('CREATE INDEX company_invites_email_idx ON company_invites (lower(email))');
  }

  async down() {
    this.schema.dropTable('company_invites');
    this.schema.dropTable('team_memberships');
    this.schema.dropTable('team_metadata');
    this.schema.dropTable('teams');
    this.schema.dropTable('profile_metadata');
    this.schema.dropTable('profiles');
    this.schema.dropTable('company_metadata');
    this.schema.dropTable('companies');
  }
}
