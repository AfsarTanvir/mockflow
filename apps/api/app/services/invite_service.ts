import { DateTime } from 'luxon';
import db from '@adonisjs/lucid/services/db';
import { Exception } from '@adonisjs/core/exceptions';
import TeamMember from '#models/team_member';
import type User from '#models/user';
import * as CompanyInviteQueries from '#queries/company_invite_queries';
import * as ProjectInviteQueries from '#queries/project_invite_queries';
import * as TeamMemberQueries from '#queries/team_member_queries';
import * as ProfileService from '#services/profile_service';

/** How long an invite can be accepted. */
export const INVITE_TTL = { days: 14 };

/** An open invite, to a project or to a company. The token says which. */
async function findOpen(token: string) {
  const project = await ProjectInviteQueries.findPendingByToken(token);
  if (project) return { kind: 'project' as const, invite: project };
  const company = await CompanyInviteQueries.findOpenByToken(token);
  if (company) return { kind: 'company' as const, invite: company };
  throw new Exception('This invite was used or withdrawn, or it has expired', {
    status: 404,
    code: 'E_INVITE_NOT_FOUND',
  });
}

const target = (to: { id: string; name: string; slug: string }) => ({
  id: to.id,
  name: to.name,
  slug: to.slug,
});

/**
 * Open invites for the signed-in user, newest first. None until their email is verified: anyone can
 * register an address, so only a verified one proves the invite is theirs.
 */
export async function listPendingForUser(user: User) {
  if (!user.emailVerified) return [];
  const [projects, companies] = await Promise.all([
    ProjectInviteQueries.listPendingForEmail(user.email),
    CompanyInviteQueries.listOpenForEmail(user.email),
  ]);
  const shared = (i: { token: string; email: string; role: string; createdAt: DateTime }) => ({
    token: i.token,
    email: i.email,
    role: i.role,
    createdAt: i.createdAt,
  });
  return [
    ...projects.map((i) => ({
      ...shared(i),
      kind: 'project' as const,
      project: target(i.project),
    })),
    ...companies.map((i) => ({
      ...shared(i),
      kind: 'company' as const,
      company: target(i.company),
    })),
  ].sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
}

/** Public invite metadata for the accept screen. */
export async function getByToken(token: string) {
  const found = await findOpen(token);
  const { email, role } = found.invite;
  return found.kind === 'project'
    ? { kind: found.kind, email, role, project: target(found.invite.project) }
    : { kind: found.kind, email, role, company: target(found.invite.company) };
}

/** The open invite, if it was sent to this user: to their email, which has to be verified. */
async function findOwn(token: string, user: User) {
  const found = await findOpen(token);

  if (user.email.toLowerCase() !== found.invite.email.toLowerCase()) {
    throw new Exception('This invite was sent to a different email address', {
      status: 403,
      code: 'E_EMAIL_MISMATCH',
    });
  }
  if (!user.emailVerified) {
    throw new Exception('Verify your email address first, then answer the invite', {
      status: 403,
      code: 'E_EMAIL_NOT_VERIFIED',
    });
  }
  return found;
}

/** Turn an invite down. Like a withdrawn one it is removed, so they can be invited again. */
export async function decline(token: string, user: User) {
  const { invite } = await findOwn(token, user);
  await invite.delete();
}

/**
 * Accept an invite: creates the membership and marks the invite accepted, atomically.
 */
export async function accept(token: string, user: User) {
  const found = await findOwn(token, user);

  if (found.kind === 'company') {
    const { invite } = found;
    await ProfileService.join(invite.companyId, user, invite.role, async (trx) => {
      await invite.useTransaction(trx).merge({ acceptedAt: DateTime.now() }).save();
    });
    return { companySlug: invite.company.slug };
  }

  const { invite } = found;
  const alreadyMember = await TeamMemberQueries.findForProjectUser(invite.projectId, user.id);
  if (alreadyMember) {
    throw new Exception('You are already a member of this project', {
      status: 409,
      code: 'E_ALREADY_MEMBER',
    });
  }

  await db.transaction(async (trx) => {
    await TeamMember.create(
      {
        projectId: invite.projectId,
        userId: user.id,
        role: invite.role,
        invitedAt: invite.createdAt,
      },
      { client: trx }
    );
    await invite.useTransaction(trx).merge({ acceptedAt: DateTime.now() }).save();
  });

  return { projectId: invite.projectId };
}
