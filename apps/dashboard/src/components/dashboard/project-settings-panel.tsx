'use client';

import { useState } from 'react';
import { useUpdateProject } from '@/query/projects';
import type { Project } from '@/types';
import { SettingsSection } from '@/components/layout/page';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { SwitchRow } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { ExportPanel } from './export-panel';
import { ImportPanel } from './import-panel';
import { HeadersEditor } from './headers-editor';

interface Props {
  project: Project;
  currentUserRole: string;
}

export function ProjectSettingsPanel({ project, currentUserRole }: Props) {
  const canEdit = currentUserRole === 'owner' || currentUserRole === 'admin';

  const [name, setName] = useState(project.name);
  const [basePath, setBasePath] = useState(project.basePath);
  const [isPublic, setIsPublic] = useState(project.isPublic);
  const [cors, setCors] = useState(project.settings.cors);
  const [logRequests, setLogRequests] = useState(project.settings.log_requests);
  const [globalHeaders, setGlobalHeaders] = useState<Record<string, string>>(
    project.settings.global_headers ?? {}
  );
  // Form state is seeded from `project` once; the parent keys this panel by
  // project id, so another project gets a fresh form.
  const [dirty, setDirty] = useState(false);

  const { mutate: updateProject, isPending, error, isSuccess } = useUpdateProject(project.id);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    updateProject(
      {
        name: name.trim(),
        basePath: basePath.trim(),
        isPublic,
        settings: { cors, log_requests: logRequests, global_headers: globalHeaders },
      },
      { onSuccess: () => setDirty(false) }
    );
  }

  const nameError = name.trim().length < 2 ? 'Name must be at least 2 characters' : null;
  const basePathError = !basePath.startsWith('/')
    ? 'Base path must start with /'
    : !/^\/[A-Za-z0-9._~\-/]*$/.test(basePath.trim())
      ? 'Only letters, numbers, "-", "_", ".", "~" and "/" (no :params or *)'
      : null;

  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setDirty(true);
    };

  if (!canEdit) {
    return (
      <div className="space-y-6">
        <Alert>Only admins and owners can edit project settings.</Alert>
        <ExportPanel projectId={project.id} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-6">
        <SettingsSection title="General" description="The project's name and address.">
          <div className="space-y-5">
            <Field
              label="Project name"
              htmlFor="project-name"
              error={dirty && nameError ? nameError : undefined}
            >
              <Input
                id="project-name"
                value={name}
                onChange={(e) => edit(setName)(e.target.value)}
                maxLength={100}
                aria-invalid={dirty && !!nameError}
              />
            </Field>
            <Field
              label="Base path"
              htmlFor="project-base-path"
              error={dirty && basePathError ? basePathError : undefined}
              hint={
                <>
                  Comes before every endpoint path: with <code>/v1</code>, endpoint{' '}
                  <code>/users</code> answers at <code>/mock/{project.slug}/v1/users</code>.
                  Changing it changes all of this project&apos;s addresses.
                </>
              }
            >
              <Input
                id="project-base-path"
                value={basePath}
                onChange={(e) => edit(setBasePath)(e.target.value)}
                maxLength={255}
                className="font-mono"
                placeholder="/"
                aria-invalid={dirty && !!basePathError}
              />
            </Field>
          </div>
        </SettingsSection>

        <SettingsSection
          title="Access and logging"
          description="Who can call the mocks, and what is kept."
        >
          <div className="space-y-5">
            <SwitchRow
              title="Public project"
              description="Anyone with the address can call the endpoints. Off: only members, with their sign-in token."
              checked={isPublic}
              onCheckedChange={edit(setIsPublic)}
            />
            <SwitchRow
              title="CORS"
              description={
                <>
                  Lets web pages on any site call the mocks (adds{' '}
                  <code className="font-mono">Access-Control-Allow-Origin: *</code>).
                </>
              }
              checked={cors}
              onCheckedChange={edit(setCors)}
            />
            <SwitchRow
              title="Log requests"
              description="Keep every call to the mocks and show it in the Logs tab."
              checked={logRequests}
              onCheckedChange={edit(setLogRequests)}
            />
          </div>
        </SettingsSection>

        <SettingsSection
          title="Response headers"
          description="Added to every answer in this project. An endpoint's own headers win when the names match."
        >
          <HeadersEditor value={globalHeaders} onChange={edit(setGlobalHeaders)} />
        </SettingsSection>

        {error && <Alert variant="destructive">{error.message}</Alert>}

        {/* Follows the page while there is something to save. */}
        <div
          className={cn(
            'flex items-center justify-end gap-3',
            dirty &&
              'animate-in fade-in slide-in-from-bottom-2 bg-popover/90 sticky bottom-4 z-20 rounded-xl border p-3 shadow-lg backdrop-blur-sm duration-300'
          )}
        >
          <p role="status" className="text-muted-foreground mr-auto text-sm">
            {dirty ? 'You have unsaved changes.' : isSuccess ? 'Settings saved.' : ''}
          </p>
          <Button type="submit" disabled={isPending || !dirty || !!nameError || !!basePathError}>
            {isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>

      <ExportPanel projectId={project.id} />
      <ImportPanel projectId={project.id} />
    </div>
  );
}
