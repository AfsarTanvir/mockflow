import { DateTime } from 'luxon';
import { Exception } from '@adonisjs/core/exceptions';
import type { Infer } from '@vinejs/vine/types';
import type Project from '#models/project';
import ProjectInvite from '#models/project_invite';
import * as AccessService from '#services/access_service';
import type { ProjectRole } from '#services/access_service';
import { ROLE_RANK, type RoleName } from '#services/role_rank';
import * as TeamMemberQueries from '#queries/team_member_queries';
import * as ProjectInviteQueries from '#queries/project_invite_queries';
import * as UserQueries from '#queries/user_queries';
import { INVITE_TTL } from '#services/invite_service';
import { sendInviteEmail } from '#services/email_service';
import type { inviteValidator, updateRoleValidator } from '#validators/team_validator';

export type InviteInput = Infer<typeof inviteValidator>;
export type UpdateRoleInput = Infer<typeof updateRoleValidator>;

/**
 * The legacy per-project collaborator flow (invites + project-scoped roles) does
 * not apply to team-owned projects — their access derives from team membership
 * and company role. Allowing it here would let a team admin add outsiders with
 * no company profile directly into team_members, bypassing the team model.
 */
function assertNotTeamOwned(project: Project): void {
  if (project.teamId) {
    throw new Exception(
      'This project belongs to a team — manage access through the team’s members, not project invites.',
      { status: 409, code: 'E_TEAM_OWNED_PROJECT' }
    );
  }
}

/** Admins manage members and viewers; admins are the owner's to manage. */
function assertOutranks(actor: ProjectRole, role: RoleName, message: string): void {
  if (ROLE_RANK[actor] <= ROLE_RANK[role]) {
    throw new Exception(message, { status: 403, code: 'E_FORBIDDEN' });
  }
}

/** Members + pending invites for a project, plus the requester's role. Viewer+. */
export async function listTeam(projectId: string, userId: string) {
  const { project, role } = await AccessService.assertProjectAccess(projectId, userId, 'viewer');

  const members = await TeamMemberQueries.listForProjectWithUser(project.id);
  const invites = await ProjectInviteQueries.listPendingForProject(project.id);

  return {
    members: members.map((m) => ({
      id: m.id,
      role: m.role,
      invitedAt: m.invitedAt,
      createdAt: m.createdAt,
      user: {
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        avatarUrl: m.user.avatarUrl,
      },
    })),
    invites: invites.map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      // Whoever has the token can open the invite: only for those who could have sent it.
      token:
        AccessService.hasRank(role, 'admin') && ROLE_RANK[role] > ROLE_RANK[i.role]
          ? i.token
          : null,
      createdAt: i.createdAt,
      expiresAt: i.expiresAt,
    })),
    currentUserRole: role,
  };
}

/** Invite someone to a project. Owner/admin only; only the owner can invite an admin. */
export async function invite(
  projectId: string,
  userId: string,
  inviterName: string,
  input: InviteInput
): Promise<ProjectInvite> {
  const { project, role } = await AccessService.assertProjectAccess(projectId, userId, 'admin');
  assertNotTeamOwned(project);
  assertOutranks(role, input.role, 'Only the owner can invite an admin');

  const email = input.email.toLowerCase();
  const existingUser = await UserQueries.findByEmail(email);
  if (existingUser) {
    const alreadyMember = await TeamMemberQueries.findForProjectUser(project.id, existingUser.id);
    if (alreadyMember) {
      throw new Exception('This user is already a team member', {
        status: 409,
        code: 'E_ALREADY_MEMBER',
      });
    }
  }

  await ProjectInviteQueries.deleteExpired(project.id, email);
  let created: ProjectInvite;
  try {
    created = await ProjectInvite.create({
      projectId: project.id,
      email,
      role: input.role,
      token: crypto.randomUUID(),
      invitedBy: userId,
      expiresAt: DateTime.now().plus(INVITE_TTL),
    });
  } catch (error) {
    if ((error as { code?: string }).code !== '23505') throw error;
    throw new Exception('An invite is already pending for this email', {
      status: 409,
      code: 'E_INVITE_PENDING',
    });
  }

  // Fire-and-forget — don't fail the request if email delivery fails.
  sendInviteEmail({
    toEmail: email,
    inviterName,
    projectName: project.name,
    role: input.role,
    inviteToken: created.token,
  }).catch((err) => console.error('[invite email]', err));

  return created;
}

/** Change a member's role. An admin can only move people between member and viewer. */
export async function changeRole(
  projectId: string,
  userId: string,
  memberId: string,
  input: UpdateRoleInput
) {
  const { project, role } = await AccessService.assertProjectAccess(projectId, userId, 'admin');
  assertNotTeamOwned(project);

  const target = await TeamMemberQueries.findInProjectById(project.id, memberId);
  if (!target) {
    throw new Exception('Member not found', { status: 404, code: 'E_MEMBER_NOT_FOUND' });
  }
  if (target.role === 'owner') {
    throw new Exception('Cannot change the owner role', { status: 403, code: 'E_OWNER_LOCKED' });
  }
  assertOutranks(role, target.role, 'Only the owner can change the role of an admin');
  assertOutranks(role, input.role, 'Only the owner can assign the admin role');

  target.role = input.role;
  await target.save();
  return target;
}

/** Remove a member. Owner/admin only, admins by the owner only. The owner cannot be removed. */
export async function removeMember(projectId: string, userId: string, memberId: string) {
  const { project, role } = await AccessService.assertProjectAccess(projectId, userId, 'admin');
  assertNotTeamOwned(project);

  const target = await TeamMemberQueries.findInProjectById(project.id, memberId);
  if (!target) {
    throw new Exception('Member not found', { status: 404, code: 'E_MEMBER_NOT_FOUND' });
  }
  if (target.role === 'owner') {
    throw new Exception('Cannot remove the project owner', { status: 403, code: 'E_OWNER_LOCKED' });
  }
  assertOutranks(role, target.role, 'Only the owner can remove an admin');

  await target.delete();
}

/** Revoke a pending invite. Owner/admin only, an admin's invite by the owner only. */
export async function revokeInvite(projectId: string, userId: string, inviteId: string) {
  const { project, role } = await AccessService.assertProjectAccess(projectId, userId, 'admin');
  assertNotTeamOwned(project);

  const invite = await ProjectInviteQueries.findPendingByIdInProject(project.id, inviteId);
  if (!invite) {
    throw new Exception('Invite not found', { status: 404, code: 'E_INVITE_NOT_FOUND' });
  }
  assertOutranks(role, invite.role, 'Only the owner can revoke the invite of an admin');

  await invite.delete();
}
