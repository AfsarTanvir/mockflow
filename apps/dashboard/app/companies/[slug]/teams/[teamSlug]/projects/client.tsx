'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FolderOpen, Plus, Trash2, UsersRound } from 'lucide-react';
import { useMyCompanies } from '@/query/companies';
import { useWorkspaceTeams } from '@/query/teams';
import { useTeamMembers } from '@/query/team-memberships';
import { useTeamProjects, useCreateTeamProject, useDeleteTeamProject } from '@/query/projects';
import { CreateProjectDialog } from '@/components/dashboard/create-project-dialog';
import { ProjectCard } from '@/components/dashboard/project-card';
import { TeamSubnav } from '@/components/dashboard/team-subnav';
import { EntityIcon } from '@/components/layout/entity-icon';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Page, PageHeader } from '@/components/layout/page';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useConfirm } from '@/providers/ConfirmProvider';
import type { Project } from '@/types';

export default function TeamProjectsClient({ slug, teamSlug }: { slug: string; teamSlug: string }) {
  const { data: memberships, error: companiesError } = useMyCompanies();
  const me = memberships?.find((m) => m.company.slug === slug);
  const companyId = me?.company.id ?? '';
  const myProfileId = me?.profile.id;
  const companyRole = me?.profile.role;

  const { data: teams, error: teamsError } = useWorkspaceTeams(companyId);
  const team = teams?.find((t) => t.slug === teamSlug);
  const teamId = team?.id ?? '';

  const { data: members = [] } = useTeamMembers(teamId);
  const { data: projects, error: projectsError } = useTeamProjects(teamId);
  const error = companiesError ?? teamsError ?? projectsError;

  const create = useCreateTeamProject(teamId);
  const remove = useDeleteTeamProject(teamId);
  const confirm = useConfirm();
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);

  // Create/delete is allowed for company owner/admin or a team admin.
  const isCompanyAdmin = companyRole === 'owner' || companyRole === 'admin';
  const isTeamAdmin = members.find((mm) => mm.profileId === myProfileId)?.role === 'admin';
  const canManage = isCompanyAdmin || isTeamAdmin;

  async function handleDelete(project: Project) {
    const ok = await confirm({
      title: 'Delete project?',
      description: `"${project.name}" and all its endpoints will be permanently removed.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (ok) remove.mutate(project.id);
  }

  function openForm() {
    create.reset();
    setShowForm(true);
  }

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
        actions={
          team &&
          canManage && (
            <Button onClick={openForm}>
              <Plus /> New project
            </Button>
          )
        }
      />
      <TeamSubnav slug={slug} teamSlug={teamSlug} />

      <CreateProjectDialog
        open={showForm}
        onOpenChange={setShowForm}
        isPending={create.isPending}
        error={create.error}
        onCreate={(data) =>
          create.mutate(data, {
            onSuccess: (project) =>
              router.push(`/companies/${slug}/teams/${teamSlug}/projects/${project.id}`),
          })
        }
      />

      {remove.error && <Alert variant="destructive">{remove.error.message}</Alert>}

      {(memberships && !companyId) || (teams && !team) ? (
        <EmptyState
          icon={UsersRound}
          title="You can't open this team"
          description="It doesn't exist, or you're not a member of it."
        />
      ) : error && !projects ? (
        <Alert variant="destructive">{error.message}</Alert>
      ) : !projects ? (
        <ListSkeleton className="gap-3 sm:grid-cols-2 lg:grid-cols-3" rowClassName="h-28" />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No projects yet"
          description={
            canManage ? 'Create the first project for this team.' : 'This team has no projects yet.'
          }
          action={
            canManage && (
              <Button onClick={openForm}>
                <Plus /> New project
              </Button>
            )
          }
        />
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              href={`/companies/${slug}/teams/${teamSlug}/projects/${project.id}`}
              action={
                canManage && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${project.name}`}
                    title="Delete project"
                    disabled={remove.isPending}
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => handleDelete(project)}
                  >
                    <Trash2 />
                  </Button>
                )
              }
            />
          ))}
        </div>
      )}
    </Page>
  );
}
