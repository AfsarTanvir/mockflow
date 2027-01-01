'use client';

import { UsersRound } from 'lucide-react';
import { useMyCompanies } from '@/query/companies';
import { useWorkspaceTeams } from '@/query/teams';
import { CompanyPage } from '@/components/dashboard/company-page';
import { TeamCard } from '@/components/dashboard/team-card';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';

export default function CompanyTeamsClient({ slug }: { slug: string }) {
  const { data: memberships = [] } = useMyCompanies();
  const companyId = memberships.find((m) => m.company.slug === slug)?.company.id ?? '';
  const { data: teams, error } = useWorkspaceTeams(companyId);

  return (
    <CompanyPage slug={slug}>
      {error && <Alert variant="destructive">{error.message}</Alert>}

      {!teams ? (
        !error && (
          <ListSkeleton className="gap-3 sm:grid-cols-2 lg:grid-cols-3" rowClassName="h-28" />
        )
      ) : teams.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="No teams yet"
          description="Teams you can see in this company are listed here."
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
