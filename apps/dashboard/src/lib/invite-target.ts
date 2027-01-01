import type { InviteInfo } from '@/types';
import type { AcceptedInvite } from '@/services/teams';

/** What an invite is for. */
export const inviteTarget = (invite: InviteInfo) =>
  invite.kind === 'company' ? invite.company : invite.project;

/** The page of what they just joined. */
export const joinedPath = ({ projectId, companySlug }: AcceptedInvite) =>
  companySlug ? `/companies/${companySlug}` : `/dashboard/projects/${projectId}`;
