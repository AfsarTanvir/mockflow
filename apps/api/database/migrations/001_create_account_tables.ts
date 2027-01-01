import { BaseSchema } from '@adonisjs/lucid/schema';

/**
 * People and how they sign in.
 *
 * `user_tokens` holds emailed links (verify address, reset password); the token is stored hashed.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('users', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table.string('name', 100).notNullable();
      table.string('email', 255).notNullable().unique();
      table.string('password', 255).nullable();
      table.string('avatar_url').nullable();
      table.boolean('email_verified').defaultTo(false);
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
    });
    // Sign-in ignores case.
    this.schema.raw('CREATE INDEX users_email_lower_idx ON users (lower(email))');

    this.schema.createTable('auth_access_tokens', (table) => {
      table.increments('id').unsigned().primary();
      table
        .uuid('tokenable_id')
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE');
      table.string('type').notNullable();
      table.string('name').nullable();
      table.string('hash').notNullable();
      table.text('abilities').notNullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.timestamp('last_used_at', { useTz: true }).nullable();
      table.timestamp('expires_at', { useTz: true }).nullable();
      // Sessions are looked up and revoked by user; expired ones are removed by date.
      table.index(['tokenable_id'], 'auth_access_tokens_tokenable_id_idx');
      table.index(['expires_at'], 'auth_access_tokens_expires_at_idx');
    });

    this.schema.createTable('user_tokens', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      table.enum('type', ['verify_email', 'reset_password']).notNullable();
      table.string('token', 255).notNullable().unique();
      table.timestamp('expires_at', { useTz: true }).notNullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
    });
    this.schema.raw('CREATE INDEX user_tokens_user_id_type_idx ON user_tokens (user_id, type)');
  }

  async down() {
    this.schema.dropTable('user_tokens');
    this.schema.dropTable('auth_access_tokens');
    this.schema.dropTable('users');
  }
}
