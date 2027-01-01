'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCreateWorkspaceTeam } from '@/query/teams';
import { createTeamSchema } from '@/schema/teams';
import { TEAM_VISIBILITY_OPTIONS } from '@/constants/team-visibility';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export function CreateTeamDialog({
  companyId,
  open,
  onOpenChange,
}: {
  companyId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New team</DialogTitle>
          <DialogDescription>You can add people to it right after.</DialogDescription>
        </DialogHeader>
        <CreateTeamForm companyId={companyId} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CreateTeamForm({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const { mutate: createTeam, isPending, error } = useCreateWorkspaceTeam(companyId);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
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
          {TEAM_VISIBILITY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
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
