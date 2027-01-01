'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FolderOpen, Plus, Trash2 } from 'lucide-react';
import { useTeamProjects, useCreateTeamProject, useDeleteTeamProject } from '@/query/projects';
import { CreateProjectDialog } from '@/components/dashboard/create-project-dialog';
import { ProjectCard } from '@/components/dashboard/project-card';
import { TeamPage, type TeamView } from '@/components/dashboard/team-page';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useConfirm } from '@/providers/ConfirmProvider';
import type { Project } from '@/types';

export default function TeamProjectsClient({ slug, teamSlug }: { slug: string; teamSlug: string }) {
  const [creating, setCreating] = useState(false);

  return (
    <TeamPage
      slug={slug}
      teamSlug={teamSlug}
      actions={({ canManage }) =>
        canManage && (
          <Button onClick={() => setCreating(true)}>
            <Plus /> New project
          </Button>
        )
      }
    >
      {(view) => (
        <TeamProjects
          slug={slug}
          teamSlug={teamSlug}
          view={view}
          creating={creating}
          setDialog={setCreating}
        />
      )}
    </TeamPage>
  );
}

function TeamProjects({
  slug,
  teamSlug,
  view: { team, canManage },
  creating,
  setDialog,
}: {
  slug: string;
  teamSlug: string;
  view: TeamView;
  creating: boolean;
  setDialog: (open: boolean) => void;
}) {
  const { data: projects, error } = useTeamProjects(team.id);
  const create = useCreateTeamProject(team.id);
  const remove = useDeleteTeamProject(team.id);
  const confirm = useConfirm();
  const router = useRouter();

  async function handleDelete(project: Project) {
    const ok = await confirm({
      title: 'Delete project?',
      description: `"${project.name}" and all its endpoints will be permanently removed.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (ok) remove.mutate(project.id);
  }

  return (
    <>
      <CreateProjectDialog
        open={creating}
        onOpenChange={setDialog}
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

      {error && !projects ? (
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
              <Button onClick={() => setDialog(true)}>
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
    </>
  );
}
