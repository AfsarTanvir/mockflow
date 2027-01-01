'use client';

import Link from 'next/link';
import { ArrowRight, FolderOpen, Settings, Users, UsersRound } from 'lucide-react';
import { useMyCompanies } from '@/query/companies';
import { useProfilesInCompany } from '@/query/profiles';
import { useCompanyProjects } from '@/query/projects';
import { useWorkspaceTeams } from '@/query/teams';
import { CompanyPage } from '@/components/dashboard/company-page';
import { MemberGrid } from '@/components/dashboard/member-grid';
import { TeamCard } from '@/components/dashboard/team-card';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Section } from '@/components/layout/page';
import { PersonAvatar } from '@/components/layout/person-avatar';
import { StatCard } from '@/components/layout/stat-card';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

function SeeAll({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="group text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm transition-colors"
    >
      See all
      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export default function CompanyOverviewClient({ slug }: { slug: string }) {
  const { data: memberships = [] } = useMyCompanies();
  const me = memberships.find((m) => m.company.slug === slug);
  const isAdmin = me?.profile.role === 'owner' || me?.profile.role === 'admin';
  const companyId = me?.company.id ?? '';
  const base = `/companies/${slug}`;

  const { data: profiles, error: profilesError } = useProfilesInCompany(companyId);
  const { data: teams, error: teamsError } = useWorkspaceTeams(companyId);
  // Only owners and admins may read the company-wide list.
  const { data: projects, error: projectsError } = useCompanyProjects(isAdmin ? companyId : '');
  const members = profiles?.filter((p) => p.status !== 'inactive');
  const error = profilesError ?? teamsError ?? projectsError;
  const count = (list: unknown[] | undefined, failed: unknown) =>
    list?.length.toLocaleString() ?? (failed ? '–' : undefined);

  return (
    <CompanyPage
      slug={slug}
      actions={
        isAdmin && (
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href={`${base}/settings`} />}
          >
            <Settings /> Settings
          </Button>
        )
      }
    >
      {error && <Alert variant="destructive">{error.message}</Alert>}

      <div className="stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Members"
          icon={Users}
          href={`${base}/members`}
          value={count(members, profilesError)}
        />
        <StatCard
          label="Teams"
          icon={UsersRound}
          href={`${base}/teams`}
          value={count(teams, teamsError)}
        />
        {isAdmin && (
          <StatCard
            label="Team projects"
            icon={FolderOpen}
            href={`${base}/projects`}
            value={count(projects, projectsError)}
          />
        )}
        <Link href={`${base}/me`} className="rounded-xl outline-hidden">
          <Card className="h-full flex-row items-center gap-3 p-4 sm:p-5">
            <PersonAvatar
              name={me?.profile.displayName ?? ''}
              src={me?.profile.avatarUrl}
              className="size-11"
            />
            <div className="min-w-0">
              <p className="text-foreground truncate text-sm font-medium">
                {me?.profile.displayName}
              </p>
              <p className="text-muted-foreground text-xs">Edit your profile here</p>
            </div>
          </Card>
        </Link>
      </div>

      {(members || !profilesError) && (
        <Section title="People" action={<SeeAll href={`${base}/members`} />}>
          {members ? (
            <MemberGrid
              slug={slug}
              members={members.slice(0, 6).map((p) => ({
                profileId: p.id,
                displayName: p.displayName,
                avatarUrl: p.avatarUrl,
                role: p.role,
                subtitle: p.jobTitle,
              }))}
            />
          ) : (
            <ListSkeleton className="gap-3 sm:grid-cols-2 lg:grid-cols-3" />
          )}
        </Section>
      )}

      {teams && teams.length > 0 && (
        <Section title="Teams" action={<SeeAll href={`${base}/teams`} />}>
          <div className="stagger grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            {teams.slice(0, 3).map((t) => (
              <TeamCard key={t.id} team={t} href={`${base}/teams/${t.slug}/members`} />
            ))}
          </div>
        </Section>
      )}
    </CompanyPage>
  );
}
