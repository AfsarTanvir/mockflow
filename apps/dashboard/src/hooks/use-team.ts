'use client';

import { useMyCompanies } from '@/query/companies';
import { useTeamMembers } from '@/query/team-memberships';
import { useWorkspaceTeams } from '@/query/teams';

/** The team at /companies/[slug]/teams/[teamSlug], and what the viewer may do there. */
export function useTeamBySlug(slug: string, teamSlug: string) {
  const companies = useMyCompanies();
  const me = companies.data?.find((m) => m.company.slug === slug);
  const companyId = me?.company.id ?? '';
  const teams = useWorkspaceTeams(companyId);
  const team = teams.data?.find((t) => t.slug === teamSlug);
  const members = useTeamMembers(team?.id ?? '');

  const isCompanyAdmin = me?.profile.role === 'owner' || me?.profile.role === 'admin';
  const mine = members.data?.find((m) => m.profileId === me?.profile.id);

  return {
    company: me?.company,
    team,
    members,
    myProfileId: me?.profile.id,
    /** Company owners and admins, and the team's own admins. */
    canManage: isCompanyAdmin || mine?.role === 'admin',
    /** It doesn't exist, or they can't see it. */
    missing: (!!companies.data && !me) || (!!teams.data && !team),
    error: companies.error ?? teams.error,
  };
}
