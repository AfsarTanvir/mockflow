'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, UsersRound } from 'lucide-react';
import { useMyCompanies } from '@/query/companies';
import { useWorkspaceTeams, useCreateWorkspaceTeam } from '@/query/teams';
import { useActiveCompanySlug } from '@/hooks/use-active-company';
import { createTeamSchema, type CreateTeamInput } from '@/schema/teams';
import { TeamCard } from '@/components/dashboard/team-card';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Page, PageHeader } from '@/components/layout/page';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export default function TeamsListClient() {
  const { data: memberships = [], error: companiesError } = useMyCompanies();
  const activeSlug = useActiveCompanySlug();
  const active = memberships.find((m) => m.company.slug === activeSlug) ?? memberships[0];
  const companyId = active?.company.id ?? '';
  const { data: teams, error: teamsError } = useWorkspaceTeams(companyId);
  const error = companiesError ?? teamsError;
  const [creating, setCreating] = useState(false);

  // The company's "members can create teams" setting is checked by the API.
  const canCreate = !!active && active.profile.role !== 'viewer';
  const newTeam = canCreate && (
    <Button onClick={() => setCreating(true)}>
      <Plus /> New team
    </Button>
  );

  return (
    <Page>
      <PageHeader
        title="Teams"
        description={
          active
            ? `Groups of people in ${active.company.name} who share projects.`
            : 'Groups of people who share projects.'
        }
        actions={newTeam}
      />

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New team</DialogTitle>
            <DialogDescription>You can add people to it right after.</DialogDescription>
          </DialogHeader>
          <CreateTeamForm companyId={companyId} onClose={() => setCreating(false)} />
        </DialogContent>
      </Dialog>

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
            <TeamCard key={t.id} team={t} href={`/dashboard/teams/${t.id}`} />
          ))}
        </div>
      )}
    </Page>
  );
}

function CreateTeamForm({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const { mutate: createTeam, isPending, error } = useCreateWorkspaceTeam(companyId);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateTeamInput>({
    resolver: zodResolver(createTeamSchema),
    defaultValues: { name: '', visibility: 'private' },
  });

  return (
    <form
      onSubmit={handleSubmit((data) => createTeam(data, { onSuccess: onClose }))}
      className="space-y-5"
      noValidate
    >
      {error && <Alert variant="destructive">{error.message}</Alert>}
      <Field label="Name" htmlFor="team-name" error={errors.name?.message}>
        <Input
          id="team-name"
          autoFocus
          {...register('name')}
          placeholder="Backend, Design, Support…"
          aria-invalid={!!errors.name}
        />
      </Field>
      <Field label="Description (optional)" htmlFor="team-description">
        <Input
          id="team-description"
          {...register('description')}
          placeholder="What does this team work on?"
        />
      </Field>
      <Field label="Who can see it" htmlFor="team-visibility">
        <Select id="team-visibility" {...register('visibility')} className="w-full">
          <option value="private">Only its members</option>
          <option value="company_member_only">Everyone in the company</option>
          <option value="public">Anyone, if the company is public too</option>
        </Select>
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Creating…' : 'Create team'}
        </Button>
      </div>
    </form>
  );
}
