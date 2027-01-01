import { BaseSchema } from '@adonisjs/lucid/schema';

/**
 * AI assistant (bring your own key). Everything here is private to one user:
 *
 * - `ai_connections`: one per provider. `api_key` is encrypted with APP_SECRET.
 * - `ai_conversations`: `locked_until` stops two runs writing to the same chat; it
 *   expires on its own, so a crashed run can't block the chat for good.
 * - `ai_messages`: one row per turn, ordered by the identity `id`. An assistant row
 *   holds its tool calls with their results. `tool_calls` and `provider_data` are JSON
 *   in `text` columns: jsonb rejects \u0000, which mock bodies may contain, and
 *   re-orders keys, while a provider's own message must be sent back unchanged.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('ai_connections', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      table.string('provider', 20).notNullable();
      table.text('api_key').notNullable();
      table.string('key_hint', 8).notNullable();
      table.string('model', 200).notNullable();
      table.boolean('is_active').notNullable().defaultTo(false);
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.unique(['user_id', 'provider']);
    });

    this.schema.createTable('ai_conversations', (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery);
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      table.string('title', 120).notNullable();
      table.boolean('auto_approve').notNullable().defaultTo(false);
      table.timestamp('locked_until', { useTz: true }).nullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.index(['user_id', 'updated_at']);
    });

    this.schema.createTable('ai_messages', (table) => {
      table.bigIncrements('id');
      table
        .uuid('conversation_id')
        .notNullable()
        .references('id')
        .inTable('ai_conversations')
        .onDelete('CASCADE');
      table.string('role', 10).notNullable();
      table.text('content').notNullable();
      table.text('tool_calls').nullable();
      table.text('provider_data').nullable();
      table.string('fingerprint', 64).nullable();
      table.string('model', 200).nullable();
      table.integer('input_tokens').nullable();
      table.integer('output_tokens').nullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.index(['conversation_id', 'id']);
    });
  }

  async down() {
    this.schema.dropTable('ai_messages');
    this.schema.dropTable('ai_conversations');
    this.schema.dropTable('ai_connections');
  }
}
