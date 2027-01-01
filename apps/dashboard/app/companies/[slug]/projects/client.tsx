'use client';

import { useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { useMyCompanies } from '@/query/companies';
import { useCompanyProjects } from '@/query/projects';
import { CompanyPage } from '@/components/dashboard/company-page';
import { ProjectCard } from '@/components/dashboard/project-card';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';

export default function CompanyProjectsClient({ slug }: { slug: string }) {
  const { data: memberships = [] } = useMyCompanies();
  const me = memberships.find((m) => m.company.slug === slug);
  const companyId = me?.company.id ?? '';
  const companyRole = me?.profile.role;
  const isAdmin = companyRole === 'owner' || companyRole === 'admin';

  // Only owners/admins can read the company-wide list (backend enforces too).
  const { data: projects = [], isLoading, error } = useCompanyProjects(isAdmin ? companyId : '');
  const [teamFilter, setTeamFilter] = useState<string>('all');

  // Distinct teams present in the list, for the filter bar.
  const teamsById = new Map<string, { id: string; name: string; slug: string }>();
  for (const p of projects) if (p.team) teamsById.set(p.team.id, p.team);
  const teams = [...teamsById.values()];

  const filtered =
    teamFilter === 'all' ? projects : projects.filter((p) => p.team?.id === teamFilter);

  return (
    <CompanyPage slug={slug}>
      {me && !isAdmin ? (
        <EmptyState
          icon={FolderOpen}
          title="Owners and admins only"
          description="Open a team to see its projects."
        />
      ) : !me || isLoading ? (
        <ListSkeleton className="gap-3 sm:grid-cols-2 lg:grid-cols-3" rowClassName="h-28" />
      ) : error && projects.length === 0 ? (
        <Alert variant="destructive">{error.message}</Alert>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No projects yet"
          description="Projects created by this company's teams appear here."
        />
      ) : (
        <>
          {teams.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by team">
              {[{ id: 'all', name: 'All teams' }, ...teams].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={teamFilter === t.id}
                  onClick={() => setTeamFilter(t.id)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    teamFilter === t.id
                      ? 'border-primary/40 bg-primary/10 text-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  {t.name}
                </button>
              ))}
            </div>
          )}
          <div
            key={teamFilter}
            className="stagger grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
          >
            {filtered.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                team={project.team?.name}
                href={
                  project.team
                    ? `/companies/${slug}/teams/${project.team.slug}/projects/${project.id}?from=company`
                    : undefined
                }
              />
            ))}
          </div>
        </>
      )}
    </CompanyPage>
  );
}
