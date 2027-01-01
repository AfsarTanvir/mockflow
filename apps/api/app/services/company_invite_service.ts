import { Exception } from '@adonisjs/core/exceptions';
import { DateTime } from 'luxon';
import CompanyInvite from '#models/company_invite';
import type Profile from '#models/profile';
import type { ProfileRole } from '#models/profile';
import * as CompanyInviteQueries from '#queries/company_invite_queries';
import * as CompanyQueries from '#queries/company_queries';
import * as ProfileQueries from '#queries/profile_queries';
import * as UserQueries from '#queries/user_queries';
import { sendInviteEmail } from '#services/email_service';
import { INVITE_TTL } from '#services/invite_service';
import { ROLE_RANK } from '#services/role_rank';

export interface CompanyInviteInput {
  email: string;
  role?: Exclude<ProfileRole, 'owner'>;
}

const view = (invite: CompanyInvite) => ({
  id: invite.id,
  email: invite.email,
  role: invite.role,
  token: invite.token,
  createdAt: invite.createdAt,
  expiresAt: invite.expiresAt,
});

/** Admin+ of this very company. */
function assertAdmin(companyId: string, actor: Profile): void {
  if (actor.companyId !== companyId) {
    throw new Exception('Access denied', { status: 403, code: 'E_FORBIDDEN' });
  }
  if (ROLE_RANK[actor.role] < ROLE_RANK.admin) {
    throw new Exception('Only admin or owner can invite members', {
      status: 403,
      code: 'E_FORBIDDEN',
    });
  }
}

/** Open invites of a company. Admin+, with the links only for roles below the actor's own. */
export async function list(companyId: string, actor: Profile) {
  assertAdmin(companyId, actor);
  const invites = await CompanyInviteQueries.listOpenForCompany(companyId);
  return invites.map((i) => ({
    ...view(i),
    token: ROLE_RANK[actor.role] > ROLE_RANK[i.role] ? i.token : null,
  }));
}

/**
 * Invite someone to a company by email. Admin+, and only to a role below the actor's own. The answer
 * is the same whether or not the address has an account; only people already in the company are told
 * apart, and the actor can see those anyway.
 */
export async function invite(
  companyId: string,
  actor: Profile,
  inviterName: string,
  input: CompanyInviteInput
) {
  assertAdmin(companyId, actor);
  const role = input.role ?? 'member';
  if (ROLE_RANK[actor.role] <= ROLE_RANK[role]) {
    throw new Exception('You can only invite to a role below your own', {
      status: 403,
      code: 'E_FORBIDDEN',
    });
  }

  const email = input.email.toLowerCase();
  const company = await CompanyQueries.findById(companyId);
  if (!company) throw new Exception('Company not found', { status: 404 });

  const user = await UserQueries.findByEmail(email);
  const profile =
    user && (await ProfileQueries.findByUserAndCompanyWithMetadata(user.id, companyId));
  if (profile && profile.status !== 'inactive') {
    throw new Exception(
      profile.status === 'suspended'
        ? 'This user is already a member (suspended). Reactivate them instead.'
        : 'This user is already a member of the company',
      { status: 409, code: 'E_ALREADY_MEMBER' }
    );
  }

  await CompanyInviteQueries.deleteExpired(companyId, email);
  let created: CompanyInvite;
  try {
    created = await CompanyInvite.create({
      companyId,
      email,
      role,
      token: crypto.randomUUID(),
      invitedBy: actor.userId,
      expiresAt: DateTime.now().plus(INVITE_TTL),
    });
  } catch (error) {
    if ((error as { code?: string }).code !== '23505') throw error;
    throw new Exception('An invite is already pending for this email', {
      status: 409,
      code: 'E_INVITE_PENDING',
    });
  }

  // Not awaited: the invite also works by its link when the email can't be sent.
  sendInviteEmail({
    toEmail: email,
    inviterName,
    projectName: company.name,
    role,
    inviteToken: created.token,
  }).catch((err) => console.error('[invite email]', err));

  return view(created);
}

/** Withdraw an open invite. Admin+. */
export async function revoke(companyId: string, actor: Profile, inviteId: string): Promise<void> {
  assertAdmin(companyId, actor);
  const invite = await CompanyInviteQueries.findOpenByIdInCompany(companyId, inviteId);
  if (!invite) {
    throw new Exception('Invite not found', { status: 404, code: 'E_INVITE_NOT_FOUND' });
  }
  if (ROLE_RANK[actor.role] <= ROLE_RANK[invite.role]) {
    throw new Exception('You can only revoke invites to a role below your own', {
      status: 403,
      code: 'E_FORBIDDEN',
    });
  }
  await invite.delete();
}
