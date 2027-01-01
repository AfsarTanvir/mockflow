'use client';

import { UsersRound } from 'lucide-react';
import { useMyCompanies } from '@/query/companies';
import { useWorkspaceTeams } from '@/query/teams';
import { useTeamMembers } from '@/query/team-memberships';
import { MemberGrid } from '@/components/dashboard/member-grid';
import { TeamSubnav } from '@/components/dashboard/team-subnav';
import { EntityIcon } from '@/components/layout/entity-icon';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Page, PageHeader } from '@/components/layout/page';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';

export default function TeamMembersClient({ slug, teamSlug }: { slug: string; teamSlug: string }) {
  const { data: memberships, error: companiesError } = useMyCompanies();
  const companyId = memberships?.find((m) => m.company.slug === slug)?.company.id ?? '';
  const { data: teams, error: teamsError } = useWorkspaceTeams(companyId);
  const team = teams?.find((t) => t.slug === teamSlug);
  const { data: members, error: membersError } = useTeamMembers(team?.id ?? '');
  const error = companiesError ?? teamsError ?? membersError;

  return (
    <Page>
      <PageHeader
        back={{ href: `/companies/${slug}/teams`, label: 'Teams' }}
        media={
          <EntityIcon
            name={team?.name ?? 'Team'}
            color={team?.color}
            className="size-12 rounded-2xl text-sm"
          />
        }
        title={team?.name ?? 'Team'}
        description={team?.description}
      />
      <TeamSubnav slug={slug} teamSlug={teamSlug} />
      {(memberships && !companyId) || (teams && !team) ? (
        <EmptyState
          icon={UsersRound}
          title="You can't open this team"
          description="It doesn't exist, or you're not a member of it."
        />
      ) : error && !members ? (
        <Alert variant="destructive">{error.message}</Alert>
      ) : !members ? (
        <ListSkeleton className="gap-3 sm:grid-cols-2 lg:grid-cols-3" />
      ) : (
        <MemberGrid
          slug={slug}
          members={members
            .filter((m) => m.profile)
            .map((m) => ({
              profileId: m.profile!.id,
              displayName: m.profile!.displayName,
              avatarUrl: m.profile!.avatarUrl,
              role: m.role,
              subtitle: m.profile!.companyRole,
            }))}
        />
      )}
    </Page>
  );
}
