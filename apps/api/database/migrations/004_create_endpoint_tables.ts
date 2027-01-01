import { BaseSchema } from '@adonisjs/lucid/schema';

/**
 * Mock endpoints and everything that hangs on them.
 *
 * - `endpoint_scenarios`: other answers an endpoint can give; `scenario_rules` pick one by request.
 * - `scheduled_calls`: requests the external local-scheduler sends to a project's own mock, once
 *   (`run_at`) or repeatedly (`interval_seconds`). The scheduler owns the live state; this row owns
 *   the permission and the link to the project. `token_hash` is the SHA-256 of the secret it sends
 *   in `X-MockFlow-Schedule`, which lets the call reach a private mock.
 * - The links from logs and scheduled calls to an endpoint are SET NULL: restoring a version
 *   deletes and re-creates every endpoint, and then links scheduled calls again by path.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('endpoints', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table
        .uuid('project_id')
        .notNullable()
        .references('id')
        .inTable('projects')
        .onDelete('CASCADE');
      table.string('method', 10).notNullable();
      table.string('path', 500).notNullable();
      table.integer('status_code').defaultTo(200);
      table.jsonb('response_body').nullable();
      table.jsonb('response_headers').defaultTo('{}');
      table.integer('delay_ms').defaultTo(0);
      table.integer('delay_max_ms').nullable();
      table.boolean('is_active').defaultTo(true);
      table.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.unique(['project_id', 'method', 'path']);
    });
    this.schema.raw('CREATE INDEX endpoints_project_id_idx ON endpoints (project_id)');

    this.schema.createTable('endpoint_scenarios', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table
        .uuid('endpoint_id')
        .notNullable()
        .references('id')
        .inTable('endpoints')
        .onDelete('CASCADE');
      table.string('name', 80).notNullable();
      table.text('description').nullable();
      table.integer('status_code').nullable();
      table.jsonb('response_body').nullable();
      table.jsonb('response_headers').nullable();
      table.integer('delay_ms').nullable();
      table.integer('delay_max_ms').nullable();
      table.boolean('is_active').notNullable().defaultTo(false);
      table.integer('priority').notNullable().defaultTo(0);
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.unique(['endpoint_id', 'name']);
    });
    this.schema.raw(
      'CREATE INDEX endpoint_scenarios_endpoint_priority_idx ON endpoint_scenarios (endpoint_id, priority ASC)'
    );
    this.schema.raw(
      'CREATE UNIQUE INDEX endpoint_scenarios_one_active_idx ON endpoint_scenarios (endpoint_id) WHERE is_active = true'
    );

    this.schema.createTable('scenario_rules', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table
        .uuid('scenario_id')
        .notNullable()
        .references('id')
        .inTable('endpoint_scenarios')
        .onDelete('CASCADE');
      table.string('source', 10).notNullable(); // 'header' | 'query' | 'body'
      table.string('field', 255).notNullable();
      table.string('operator', 10).notNullable(); // 'equals' | 'exists'
      table.text('value').nullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
    });
    this.schema.raw('CREATE INDEX scenario_rules_scenario_id_idx ON scenario_rules (scenario_id)');

    this.schema.createTable('scheduled_calls', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table
        .uuid('project_id')
        .notNullable()
        .references('id')
        .inTable('projects')
        .onDelete('CASCADE');
      table
        .uuid('endpoint_id')
        .nullable()
        .references('id')
        .inTable('endpoints')
        .onDelete('SET NULL');
      table.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
      table.string('method', 10).notNullable();
      table.string('path', 500).notNullable();
      table.jsonb('request_headers').notNullable().defaultTo(JSON.stringify({}));
      table.text('request_body').nullable();
      table.string('mode', 10).notNullable();
      table.timestamp('run_at', { useTz: true }).nullable();
      table.integer('interval_seconds').nullable();
      table.boolean('is_active').notNullable().defaultTo(true);
      table.string('scheduler_job_id', 64).notNullable();
      table.string('token_hash', 64).notNullable().unique();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
    });
    this.schema.raw(`
      ALTER TABLE scheduled_calls ADD CONSTRAINT scheduled_calls_mode_check CHECK (
        (mode = 'once' AND run_at IS NOT NULL AND interval_seconds IS NULL)
        OR (mode = 'repeat' AND interval_seconds >= 60 AND run_at IS NULL)
      )
    `);
    this.schema.raw(
      'CREATE INDEX scheduled_calls_project_id_idx ON scheduled_calls (project_id, created_at)'
    );
    this.schema.raw(
      'CREATE INDEX scheduled_calls_endpoint_id_idx ON scheduled_calls (endpoint_id)'
    );
    this.schema.raw('CREATE INDEX scheduled_calls_created_by_idx ON scheduled_calls (created_by)');

    this.schema.createTable('request_logs', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table
        .uuid('project_id')
        .notNullable()
        .references('id')
        .inTable('projects')
        .onDelete('CASCADE');
      table
        .uuid('endpoint_id')
        .nullable()
        .references('id')
        .inTable('endpoints')
        .onDelete('SET NULL');
      table.string('method', 10).notNullable();
      table.string('path', 500).notNullable();
      table.integer('status_code').notNullable();
      table.integer('duration').notNullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
    });
    // Pages continue after a (created_at, id) pair, so the indexes hold the whole sort key:
    // one for a project's log, one for the admins' log of everything.
    this.schema.raw(
      'CREATE INDEX request_logs_project_id_keyset_idx ON request_logs (project_id, created_at DESC, id DESC)'
    );
    this.schema.raw(
      'CREATE INDEX request_logs_created_at_keyset_idx ON request_logs (created_at DESC, id DESC)'
    );
    // An endpoint's last call is one index entry; deleting an endpoint uses it too.
    this.schema.raw(
      'CREATE INDEX request_logs_endpoint_id_created_at_idx ON request_logs (endpoint_id, created_at DESC)'
    );
  }

  async down() {
    this.schema.dropTable('request_logs');
    this.schema.dropTable('scheduled_calls');
    this.schema.dropTable('scenario_rules');
    this.schema.dropTable('endpoint_scenarios');
    this.schema.dropTable('endpoints');
  }
}
