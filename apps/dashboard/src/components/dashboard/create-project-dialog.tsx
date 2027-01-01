'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createProjectSchema, type CreateProjectInput } from '@/schema/projects';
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

type Props = {
  onOpenChange: (open: boolean) => void;
  onCreate: (data: CreateProjectInput) => void;
  isPending: boolean;
  error: Error | null;
};

export function CreateProjectDialog({ open, ...props }: Props & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New project</DialogTitle>
          <DialogDescription>A project is one mock API with its own address.</DialogDescription>
        </DialogHeader>
        {/* Mounted with the dialog, so every opening starts with an empty form. */}
        <ProjectForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

function ProjectForm({ onOpenChange, onCreate, isPending, error }: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateProjectInput>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: { basePath: '/', isPublic: false },
  });

  return (
    <form onSubmit={handleSubmit(onCreate)} noValidate className="space-y-5">
      {error && <Alert variant="destructive">{error.message}</Alert>}
      <Field label="Name" htmlFor="name" error={errors.name?.message}>
        <Input
          id="name"
          autoFocus
          placeholder="Online store"
          aria-invalid={!!errors.name}
          {...register('name')}
        />
      </Field>
      <Field
        label="Base path"
        htmlFor="basePath"
        error={errors.basePath?.message}
        hint="Comes before every endpoint path, for example /v1. Leave / for none."
      >
        <Input
          id="basePath"
          className="font-mono"
          aria-invalid={!!errors.basePath}
          {...register('basePath')}
        />
      </Field>
      <label className="hover:bg-muted/50 flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors">
        <input
          type="checkbox"
          id="isPublic"
          {...register('isPublic')}
          className="accent-primary mt-0.5 size-4"
        />
        <span>
          <span className="text-foreground block text-sm font-medium">Public</span>
          <span className="text-muted-foreground block text-xs">
            Anyone with the address can call it. A private project only answers its members.
          </span>
        </span>
      </label>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Creating…' : 'Create project'}
        </Button>
      </div>
    </form>
  );
}
