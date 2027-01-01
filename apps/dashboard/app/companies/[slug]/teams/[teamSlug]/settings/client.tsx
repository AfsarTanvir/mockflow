'use client';

import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Settings, Trash2 } from 'lucide-react';
import { TeamPage } from '@/components/dashboard/team-page';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { SettingsSection } from '@/components/layout/page';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { TEAM_VISIBILITY_OPTIONS } from '@/constants/team-visibility';
import { notify } from '@/lib/notify';
import { useConfirm } from '@/providers/ConfirmProvider';
import { useDeleteWorkspaceTeam, useUpdateWorkspaceTeam } from '@/query/teams';
import { createTeamSchema } from '@/schema/teams';
import type { Team } from '@/types';

export default function TeamSettingsClient({ slug, teamSlug }: { slug: string; teamSlug: string }) {
  return (
    <TeamPage slug={slug} teamSlug={teamSlug}>
      {({ team, canManage, members }) =>
        canManage ? (
          <div className="space-y-6">
            <Details key={team.id} team={team} />
            <DeleteTeam team={team} slug={slug} />
          </div>
        ) : members.isLoading ? (
          <ListSkeleton rows={2} />
        ) : (
          <EmptyState
            icon={Settings}
            title="Admins only"
            description="A team admin, or an owner or admin of the company, can change this team."
          />
        )
      }
    </TeamPage>
  );
}

const detailsSchema = createTeamSchema.pick({ name: true, description: true, visibility: true });

function Details({ team }: { team: Team }) {
  const { mutate: update, isPending, error } = useUpdateWorkspaceTeam(team.id, team.companyId);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(detailsSchema),
    defaultValues: {
      name: team.name,
      description: team.description ?? '',
      visibility: team.visibility,
    },
  });

  return (
    <SettingsSection title="Details" description="The team's name and who can see it.">
      <form
        noValidate
        className="space-y-5"
        onSubmit={handleSubmit((data) =>
          update(data, {
            onSuccess: () => {
              reset(data);
              notify('Team saved');
            },
          })
        )}
      >
        {error && <Alert variant="destructive">{error.message}</Alert>}
        <Field label="Name" htmlFor="team-name" error={errors.name?.message}>
          <Input id="team-name" {...register('name')} aria-invalid={!!errors.name} />
        </Field>
        <Field
          label="Description (optional)"
          htmlFor="team-description"
          error={errors.description?.message}
        >
          <Input id="team-description" {...register('description')} />
        </Field>
        <Field label="Who can see it" htmlFor="team-visibility">
          <Select id="team-visibility" {...register('visibility')} className="w-full">
            {TEAM_VISIBILITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex justify-end">
          <Button type="submit" disabled={isPending || !isDirty}>
            {isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </SettingsSection>
  );
}

function DeleteTeam({ team, slug }: { team: Team; slug: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const { mutate: remove, isPending, error } = useDeleteWorkspaceTeam(team.companyId);

  async function handleDelete() {
    const ok = await confirm({
      title: 'Delete team?',
      description: `"${team.name}" and every project in it will be permanently deleted. This cannot be undone.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    remove(team.id, { onSuccess: () => router.push(`/companies/${slug}/teams`) });
  }

  return (
    <SettingsSection
      tone="danger"
      title="Delete this team"
      description="Its projects and their mocks are deleted with it. The people stay in the company."
    >
      {error && (
        <Alert variant="destructive" className="mb-4">
          {error.message}
        </Alert>
      )}
      <Button variant="destructive" onClick={handleDelete} disabled={isPending}>
        <Trash2 /> {isPending ? 'Deleting…' : 'Delete team'}
      </Button>
    </SettingsSection>
  );
}
