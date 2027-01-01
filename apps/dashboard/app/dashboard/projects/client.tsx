'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FolderOpen, Plus, Trash2 } from 'lucide-react';
import { useUser } from '@/query/auth';
import { useOverview } from '@/query/overview';
import { useProjects, useCreateProject, useDeleteProject } from '@/query/projects';
import { CreateProjectDialog } from '@/components/dashboard/create-project-dialog';
import { ProjectCard } from '@/components/dashboard/project-card';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Page, PageHeader } from '@/components/layout/page';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { SearchInput } from '@/components/ui/search-input';
import { useConfirm } from '@/providers/ConfirmProvider';
import type { Project, User } from '@/types';

/** `?new=1` opens the form for a new project right away. */
export default function ProjectsClient({ initialUser }: { initialUser: User }) {
  const { data: user } = useUser({ initialData: initialUser });
  const { data: projects = [], isLoading, error } = useProjects();
  const { data: overview } = useOverview();
  const create = useCreateProject();
  const remove = useDeleteProject();
  const confirm = useConfirm();
  const router = useRouter();
  // Read here and not in page.tsx: Back restores that page with the query it had at first.
  const fromLink = useSearchParams().has('new');
  const [creating, setCreating] = useState(fromLink);
  const [search, setSearch] = useState('');

  if (!user) return null;

  const q = search.trim().toLowerCase();
  const shown = projects.filter((p) => `${p.name} ${p.slug}`.toLowerCase().includes(q));
  const failure = error ?? remove.error;

  async function handleDelete(project: Project) {
    const ok = await confirm({
      title: 'Delete project?',
      description: `"${project.name}" and all its endpoints will be permanently removed.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (ok) remove.mutate(project.id);
  }

  /** After the form was used or closed, a reload or Back should not open it again. */
  function forgetLink() {
    if (fromLink) window.history.replaceState(null, '', window.location.pathname);
  }

  function setDialog(open: boolean) {
    setCreating(open);
    if (!open) forgetLink();
  }

  function openForm() {
    create.reset();
    setCreating(true);
  }

  return (
    <Page>
      <PageHeader
        title="Projects"
        description="Each project is one mock API with its own address, members and history."
        actions={
          <Button onClick={openForm}>
            <Plus /> New project
          </Button>
        }
      />

      <CreateProjectDialog
        open={creating}
        onOpenChange={setDialog}
        isPending={create.isPending}
        error={create.error}
        onCreate={(data) =>
          create.mutate(data, {
            onSuccess: (project) => {
              forgetLink();
              router.push(`/dashboard/projects/${project.id}`);
            },
          })
        }
      />

      {failure && <Alert variant="destructive">{failure.message}</Alert>}

      {isLoading ? (
        <ListSkeleton
          rows={6}
          className="gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
          rowClassName="h-28"
        />
      ) : projects.length === 0 ? (
        !error && (
          <EmptyState
            icon={FolderOpen}
            title="No projects yet"
            description="Create one, add an endpoint, and call it from your app a minute later."
            action={
              <Button onClick={openForm}>
                <Plus /> Create your first project
              </Button>
            }
          />
        )
      ) : (
        <>
          {(projects.length > 6 || search) && (
            <SearchInput value={search} onChange={setSearch} placeholder="Search projects…" />
          )}
          {shown.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center text-sm">
              No projects match “{search}”.
            </p>
          ) : (
            <div className="stagger grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {shown.map((project) => {
                const isOwner = !project.userRole || project.userRole === 'owner';
                return (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    endpoints={overview && (overview.endpointsByProject[project.id] ?? 0)}
                    action={
                      isOwner && (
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
                );
              })}
            </div>
          )}
        </>
      )}
    </Page>
  );
}
