'use client';

import { useState } from 'react';
import {
  ArrowDownUp,
  Globe,
  History,
  Lock,
  Plus,
  ScrollText,
  Settings,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useUser } from '@/query/auth';
import { useProject } from '@/query/projects';
import {
  useEndpoints,
  useCreateEndpoint,
  useUpdateEndpoint,
  useDeleteEndpoint,
  useToggleEndpoint,
} from '@/query/endpoints';
import { EndpointForm, type EndpointFormPayload } from '@/components/dashboard/endpoint-form';
import { EndpointList } from '@/components/dashboard/endpoint-list';
import { TeamPanel } from '@/components/dashboard/team-panel';
import { VersionPanel } from '@/components/dashboard/version-panel';
import { API_URL } from '@/lib/api-url';
import { ProjectSettingsPanel } from '@/components/dashboard/project-settings-panel';
import { ExportPanel } from '@/components/dashboard/export-panel';
import { ImportPanel } from '@/components/dashboard/import-panel';
import { LogsPanel } from '@/components/dashboard/logs-panel';
import { EntityIcon } from '@/components/layout/entity-icon';
import { Page, PageHeader } from '@/components/layout/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useConfirm } from '@/providers/ConfirmProvider';
import { useTeam } from '@/query/teams';
import { useSchedulerStatus } from '@/query/scheduled-calls';
import { unavailableMessage } from '@/lib/scheduler-status';
import type { User, Project, Endpoint } from '@/types';

const TABS = [
  { value: 'endpoints', label: 'Endpoints', icon: Zap },
  { value: 'team', label: 'Team', icon: Users },
  { value: 'history', label: 'History', icon: History },
  { value: 'logs', label: 'Logs', icon: ScrollText },
  { value: 'transfer', label: 'Import & export', icon: ArrowDownUp },
  { value: 'settings', label: 'Settings', icon: Settings },
] as const;
type ActiveTab = (typeof TABS)[number]['value'];

export default function ProjectDetailClient({
  initialUser,
  initialProject,
  initialTab,
  back = { href: '/dashboard/projects', label: 'Projects' },
}: {
  initialUser: User;
  initialProject: Project;
  initialTab?: string;
  back?: { href: string; label: string };
}) {
  const { data: user } = useUser({ initialData: initialUser });
  const { data: project } = useProject(initialProject.id);
  const { data: endpoints = [], isLoading } = useEndpoints(initialProject.id);

  const {
    mutate: createEndpoint,
    isPending: creating,
    error: createError,
  } = useCreateEndpoint(initialProject.id);
  const {
    mutate: updateEndpoint,
    isPending: updating,
    error: updateError,
  } = useUpdateEndpoint(initialProject.id);
  const { mutate: deleteEndpoint } = useDeleteEndpoint(initialProject.id);
  const { mutate: toggleEndpoint } = useToggleEndpoint(initialProject.id);

  const { data: team } = useTeam(initialProject.id);
  const confirm = useConfirm();

  // Checked automatically when the project opens (cached 10 min in the browser
  // and in Redis); the Schedule option is disabled unless the scheduler is up.
  const { data: schedulerStatus, isError: schedulerCheckFailed } = useSchedulerStatus();
  const scheduler = {
    available: schedulerStatus?.available === true,
    message: schedulerCheckFailed
      ? 'Could not check whether the scheduler is available.'
      : unavailableMessage(schedulerStatus),
  };

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    () => TABS.find((t) => t.value === initialTab)?.value ?? 'endpoints'
  );
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [scenariosOpenId, setScenariosOpenId] = useState<string | null>(null);
  const [schedulesOpenId, setSchedulesOpenId] = useState<string | null>(null);

  const currentProject = project ?? initialProject;
  const currentUserRole = team?.currentUserRole ?? initialProject.userRole ?? 'viewer';
  const canWrite = currentUserRole !== 'viewer';
  const canManage = currentUserRole === 'owner' || currentUserRole === 'admin';
  // Endpoint paths sit under the project's base path ("/" = none), same as the API matcher.
  const basePath = (currentProject.basePath ?? '/').replace(/\/+$/, '');
  const mockBaseUrl = `${API_URL}/mock/${currentProject.slug}${basePath}`;

  function handleCreate(data: EndpointFormPayload) {
    createEndpoint(data, { onSuccess: () => setShowCreateForm(false) });
  }

  function handleUpdate(id: string, data: EndpointFormPayload) {
    updateEndpoint({ id, ...data }, { onSuccess: () => setEditingId(null) });
  }

  function handleEditClick(id: string) {
    setShowCreateForm(false);
    setScenariosOpenId(null);
    setSchedulesOpenId(null);
    setEditingId((prev) => (prev === id ? null : id));
  }

  function handleScenariosClick(id: string) {
    setShowCreateForm(false);
    setEditingId(null);
    setSchedulesOpenId(null);
    setScenariosOpenId((prev) => (prev === id ? null : id));
  }

  function handleSchedulesClick(id: string) {
    setShowCreateForm(false);
    setEditingId(null);
    setScenariosOpenId(null);
    setSchedulesOpenId((prev) => (prev === id ? null : id));
  }

  async function handleDelete(endpoint: Endpoint) {
    const ok = await confirm({
      title: 'Delete endpoint?',
      description: `${endpoint.method} ${endpoint.path} will be permanently removed.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (ok) deleteEndpoint(endpoint.id);
  }

  function handleTabChange(tab: ActiveTab) {
    setActiveTab(tab);
    // Kept in the address, so a reload or a shared link opens the same tab.
    const url = new URL(window.location.href);
    if (tab === 'endpoints') url.searchParams.delete('tab');
    else url.searchParams.set('tab', tab);
    window.history.replaceState(null, '', url);
    setShowCreateForm(false);
    setEditingId(null);
    setScenariosOpenId(null);
    setSchedulesOpenId(null);
  }

  if (!user) return null;

  return (
    <Page>
      <PageHeader
        back={back}
        media={<EntityIcon name={currentProject.name} className="size-12 rounded-2xl text-sm" />}
        title={currentProject.name}
        description={
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="bg-muted inline-flex max-w-full items-center gap-1 rounded-md py-0.5 pr-0.5 pl-2">
              <code className="text-foreground font-mono text-xs break-all">{mockBaseUrl}</code>
              <CopyButton text={mockBaseUrl} label="Copy the mock address" />
            </span>
            {currentProject.isPublic ? (
              <Badge variant="success">
                <Globe /> Public
              </Badge>
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      className="rounded-full"
                      onClick={() => handleTabChange('settings')}
                    />
                  }
                >
                  <Badge variant="muted">
                    <Lock /> Private
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  Calls need the sign-in token of a member, so a browser tab gets a 404. Make it
                  public in Settings.
                </TooltipContent>
              </Tooltip>
            )}
            {currentUserRole === 'viewer' && <Badge variant="muted">Read-only</Badge>}
          </div>
        }
        actions={
          activeTab === 'endpoints' &&
          canWrite && (
            <Button
              variant={showCreateForm ? 'outline' : 'default'}
              onClick={() => {
                setEditingId(null);
                setShowCreateForm((v) => !v);
              }}
            >
              {showCreateForm ? <X /> : <Plus />}
              {showCreateForm ? 'Cancel' : 'New endpoint'}
            </Button>
          )
        }
      />

      <Tabs
        id="project"
        label="Project sections"
        value={activeTab}
        onChange={handleTabChange}
        tabs={TABS.map((t) => ({
          ...t,
          count: t.value === 'endpoints' && !isLoading ? endpoints.length : undefined,
        }))}
      />

      {/* Keyed by tab, so each tab's content eases in when it opens. */}
      <TabPanel
        id="project"
        key={activeTab}
        value={activeTab}
        className="animate-in fade-in slide-in-from-bottom-1 duration-200 ease-out motion-reduce:animate-none"
      >
        {activeTab === 'endpoints' && (
          <div className="space-y-4">
            {showCreateForm && canWrite && (
              <Card className="animate-in fade-in slide-in-from-top-2 border-primary/30 p-5 duration-300 sm:p-6">
                <h2 className="text-foreground mb-5 text-sm font-semibold">New endpoint</h2>
                <EndpointForm
                  mode="create"
                  onSubmit={handleCreate}
                  onCancel={() => setShowCreateForm(false)}
                  isPending={creating}
                  error={createError}
                />
              </Card>
            )}

            <EndpointList
              endpoints={endpoints}
              projectId={currentProject.id}
              isLoading={isLoading}
              canWrite={canWrite}
              mockBaseUrl={mockBaseUrl}
              editingId={editingId}
              scenariosOpenId={scenariosOpenId}
              schedulesOpenId={schedulesOpenId}
              scheduler={scheduler}
              isUpdating={updating}
              updateError={updateError}
              onToggle={toggleEndpoint}
              onEditClick={handleEditClick}
              onScenariosClick={handleScenariosClick}
              onSchedulesClick={handleSchedulesClick}
              onDelete={handleDelete}
              onUpdate={handleUpdate}
              onCreateFirst={() => setShowCreateForm(true)}
              onImport={canManage ? () => handleTabChange('transfer') : undefined}
            />
          </div>
        )}

        {activeTab === 'team' && (
          <TeamPanel projectId={currentProject.id} currentUserId={user.id} />
        )}

        {activeTab === 'history' && (
          <VersionPanel projectId={currentProject.id} currentUserRole={currentUserRole} />
        )}

        {activeTab === 'logs' && (
          <LogsPanel
            project={currentProject}
            onOpenSettings={canManage ? () => handleTabChange('settings') : undefined}
          />
        )}

        {activeTab === 'transfer' && (
          <div className="space-y-6">
            <ExportPanel projectId={currentProject.id} />
            {canManage && <ImportPanel projectId={currentProject.id} />}
          </div>
        )}

        {activeTab === 'settings' && (
          <ProjectSettingsPanel
            key={currentProject.id}
            project={currentProject}
            currentUserRole={currentUserRole}
          />
        )}
      </TabPanel>
    </Page>
  );
}
