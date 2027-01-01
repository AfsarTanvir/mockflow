'use client';

import { useState } from 'react';
import { Plus, UsersRound } from 'lucide-react';
import { useMyCompanies } from '@/query/companies';
import { useWorkspaceTeams } from '@/query/teams';
import { CompanyPage } from '@/components/dashboard/company-page';
import { CreateTeamDialog } from '@/components/dashboard/create-team-dialog';
import { TeamCard } from '@/components/dashboard/team-card';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function CompanyTeamsClient({ slug }: { slug: string }) {
  const { data: memberships = [] } = useMyCompanies();
  const me = memberships.find((m) => m.company.slug === slug);
  const companyId = me?.company.id ?? '';
  const { data: teams, error } = useWorkspaceTeams(companyId);

  const [creating, setCreating] = useState(false);

  // The company's "members can create teams" setting is checked by the API.
  const newTeam = me && me.profile.role !== 'viewer' && (
    <Button onClick={() => setCreating(true)}>
      <Plus /> New team
    </Button>
  );

  return (
    <CompanyPage slug={slug} actions={newTeam}>
      <CreateTeamDialog companyId={companyId} open={creating} onOpenChange={setCreating} />
      {error && <Alert variant="destructive">{error.message}</Alert>}

      {!teams ? (
        !error && (
          <ListSkeleton className="gap-3 sm:grid-cols-2 lg:grid-cols-3" rowClassName="h-28" />
        )
      ) : teams.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="No teams yet"
          description="Put the people who work together in a team and give it its own projects."
          action={newTeam}
        />
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {teams.map((t) => (
            <TeamCard key={t.id} team={t} href={`/companies/${slug}/teams/${t.slug}/members`} />
          ))}
        </div>
      )}
    </CompanyPage>
  );
}
