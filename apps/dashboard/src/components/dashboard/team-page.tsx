'use client';

import type { ReactNode } from 'react';
import { FolderOpen, Settings, Users, UsersRound } from 'lucide-react';
import { VisibilityBadge } from '@/components/dashboard/team-card';
import { EntityIcon } from '@/components/layout/entity-icon';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Page, PageHeader } from '@/components/layout/page';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkTabs } from '@/components/ui/link-tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { useTeamBySlug } from '@/hooks/use-team';
import type { Team } from '@/types';

export type TeamView = Omit<ReturnType<typeof useTeamBySlug>, 'team'> & { team: Team };

/** Breadcrumbs, header and tabs shared by a team's pages. `children` gets the team once it is known. */
export function TeamPage({
  slug,
  teamSlug,
  actions,
  children,
}: {
  slug: string;
  teamSlug: string;
  actions?: (view: TeamView) => ReactNode;
  children: (view: TeamView) => ReactNode;
}) {
  const view = useTeamBySlug(slug, teamSlug);
  const { team, company, canManage, missing, error } = view;
  const base = `/companies/${slug}/teams`;
  const back = [
    { href: `/companies/${slug}`, label: company?.name ?? 'Company' },
    { href: base, label: 'Teams' },
  ];

  if (missing) {
    return (
      <Page>
        <PageHeader back={back} title="Team" />
        <EmptyState
          icon={UsersRound}
          title="You can't open this team"
          description="It doesn't exist, or you're not a member of it."
        />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        back={back}
        media={
          <EntityIcon
            name={team?.name ?? ''}
            color={team?.color}
            className="size-12 rounded-2xl text-sm"
          />
        }
        title={team?.name ?? (error ? 'Team' : <Skeleton className="h-7 w-48" />)}
        description={
          team && (
            <span className="flex flex-wrap items-center gap-2">
              <VisibilityBadge visibility={team.visibility} />
              {team.description}
            </span>
          )
        }
        actions={team && actions?.({ ...view, team })}
      />
      <LinkTabs
        label="Team pages"
        tabs={[
          { href: `${base}/${teamSlug}/members`, label: 'Members', icon: Users },
          { href: `${base}/${teamSlug}/projects`, label: 'Projects', icon: FolderOpen },
          ...(canManage
            ? [{ href: `${base}/${teamSlug}/settings`, label: 'Settings', icon: Settings }]
            : []),
        ]}
      />
      {team ? (
        children({ ...view, team })
      ) : error ? (
        <Alert variant="destructive">{error.message}</Alert>
      ) : (
        <ListSkeleton rows={4} />
      )}
    </Page>
  );
}
