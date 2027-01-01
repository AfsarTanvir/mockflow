import { BaseSchema } from '@adonisjs/lucid/schema';

/**
 * Project invites get the same indexes as company invites: one open invite per address and project,
 * and lookups by address (the bell asks for them all the time).
 *
 * Two indexes on teams go: the unique (company_id, slug) one already serves lookups by company, and
 * nothing filters teams by visibility.
 */
export default class extends BaseSchema {
  async up() {
    // Nothing stopped two requests at once from inviting someone twice: the newest invite stays.
    this.schema.raw(`
      DELETE FROM project_invites old USING project_invites newer
      WHERE old.accepted_at IS NULL AND newer.accepted_at IS NULL
        AND old.project_id = newer.project_id AND lower(old.email) = lower(newer.email)
        AND (old.created_at, old.id) < (newer.created_at, newer.id)`);
    this.schema.raw(
      'CREATE UNIQUE INDEX project_invites_open_unique ON project_invites (project_id, lower(email)) WHERE accepted_at IS NULL'
    );
    this.schema.raw('CREATE INDEX project_invites_email_idx ON project_invites (lower(email))');
    this.schema.raw('CREATE INDEX project_invites_project_id_idx ON project_invites (project_id)');
    this.schema.raw('DROP INDEX teams_company_id_idx');
    this.schema.raw('DROP INDEX teams_public_visibility_idx');
  }

  async down() {
    this.schema.raw('DROP INDEX project_invites_open_unique');
    this.schema.raw('DROP INDEX project_invites_email_idx');
    this.schema.raw('DROP INDEX project_invites_project_id_idx');
    this.schema.raw('CREATE INDEX teams_company_id_idx ON teams (company_id)');
    this.schema.raw(
      "CREATE INDEX teams_public_visibility_idx ON teams (visibility) WHERE visibility = 'public'"
    );
  }
}
