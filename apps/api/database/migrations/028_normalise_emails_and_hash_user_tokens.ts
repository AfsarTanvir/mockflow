import { BaseSchema } from '@adonisjs/lucid/schema';

/**
 * Email addresses in lower case, except where two accounts differ only in case: those stay as
 * they are, so that both can still sign in. Emailed links that are out keep working: their
 * tokens are hashed here the way the app now does it.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.raw(`
      UPDATE users SET email = lower(email)
      WHERE email <> lower(email)
        AND NOT EXISTS (
          SELECT 1 FROM users other WHERE other.id <> users.id AND lower(other.email) = lower(users.email)
        )`);
    this.schema.raw('CREATE INDEX users_email_lower_idx ON users (lower(email))');
    this.schema.raw(
      "UPDATE user_tokens SET token = encode(sha256(convert_to(token, 'UTF8')), 'hex')"
    );
  }

  async down() {
    this.schema.raw('DROP INDEX users_email_lower_idx');
    // A hash can't be turned back: these links have to be asked for again.
    this.schema.raw('DELETE FROM user_tokens');
  }
}
