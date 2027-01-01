'use client';

import { useState } from 'react';
import { ChevronDown, Clock, Loader2, RotateCcw, Save } from 'lucide-react';
import { useVersions, useCreateVersion, useRestoreVersion, useVersion } from '@/query/versions';
import { LoadMore } from '@/components/ui/pagination';
import { useConfirm } from '@/providers/ConfirmProvider';
import type { HttpMethod, TeamRole } from '@/types';
import { formatDate, formatRelative } from '@/lib/format';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Section } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { MethodBadge } from './method-badge';

const ROLE_RANK: Record<TeamRole, number> = {
  viewer: 0,
  member: 1,
  admin: 2,
  owner: 3,
};

function SnapshotPreview({ projectId, versionId }: { projectId: string; versionId: string }) {
  const { data, isLoading } = useVersion(projectId, versionId);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" /> Loading snapshot…
      </div>
    );
  }

  if (!data) return null;

  const { snapshot } = data;

  return (
    <div className="mt-3 space-y-2">
      <p className="text-muted-foreground text-xs">
        {snapshot.endpoints.length} endpoint{snapshot.endpoints.length !== 1 ? 's' : ''}
      </p>
      {snapshot.endpoints.length === 0 ? (
        <p className="text-xs text-muted-foreground italic">No endpoints in this snapshot</p>
      ) : (
        <div className="space-y-1">
          {snapshot.endpoints.map((ep, i) => (
            <div key={i} className="flex items-center gap-2">
              <MethodBadge method={ep.method as HttpMethod} />
              <span className="text-xs font-mono text-muted-foreground truncate">{ep.path}</span>
              <span className="text-xs text-muted-foreground shrink-0">{ep.statusCode}</span>
              {!!ep.scenarios?.length && (
                <span className="text-[10px] text-muted-foreground shrink-0">
                  {ep.scenarios.length} scenario{ep.scenarios.length === 1 ? '' : 's'}
                </span>
              )}
              {!ep.isActive && (
                <span className="text-[10px] text-muted-foreground shrink-0">inactive</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

type VersionPanelProps = {
  projectId: string;
  currentUserRole: TeamRole;
};

export function VersionPanel({ projectId, currentUserRole }: VersionPanelProps) {
  const canManage = ROLE_RANK[currentUserRole] >= ROLE_RANK['admin'];

  const {
    data: versionPages,
    isLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useVersions(projectId);
  const versions = versionPages?.pages.flatMap((page) => page.data) ?? [];
  const { mutate: createVersion, isPending: saving } = useCreateVersion(projectId);
  const { mutate: restoreVersion, isPending: restoring } = useRestoreVersion(projectId);

  const [message, setMessage] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const confirm = useConfirm();

  function handleSave() {
    createVersion(message.trim() || null, {
      onSuccess: () => setMessage(''),
    });
  }

  async function handleRestore(versionId: string, label: string) {
    const ok = await confirm({
      title: 'Restore this version?',
      description: `Restoring "${label}" replaces all current endpoints, scenarios and rules with the snapshot. The current state is saved as a new version first, so you can undo this.`,
      confirmText: 'Restore',
    });
    if (ok) {
      restoreVersion(versionId, { onSuccess: () => notify(`Restored “${label}”`) });
    }
  }

  if (isLoading) return <ListSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      {/* Save snapshot form: admin/owner only */}
      {canManage && (
        <Card className="p-5">
          <h2 className="text-foreground text-sm font-semibold">Save a snapshot</h2>
          <p className="text-muted-foreground mt-1 mb-4 text-sm">
            Keeps all endpoints, scenarios and rules as they are now, so you can go back to them.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              type="text"
              aria-label="Description"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
              placeholder="Optional description (e.g. before refactor)"
              maxLength={500}
              className="flex-1"
            />
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              Save snapshot
            </Button>
          </div>
        </Card>
      )}

      {/* Loaded so far: the feed is cursor-paginated, so there is no total. */}
      <Section title={`History (${versions.length}${hasNextPage ? '+' : ''})`}>
        {versions.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="No snapshots yet"
            description={
              canManage
                ? 'Save one before a big change, and restore it if you need to.'
                : 'An admin can save the state of this project here.'
            }
          />
        ) : (
          <ol className="stagger relative space-y-3 pl-6">
            {/* The timeline the dots sit on. */}
            <span aria-hidden className="bg-border absolute top-4 bottom-4 left-[5px] w-px" />
            {versions.map((v, i) => {
              const label = v.message ?? `Snapshot ${formatDate(v.createdAt)}`;
              const isExpanded = expandedId === v.id;
              return (
                <li key={v.id} className="relative">
                  <span
                    aria-hidden
                    className={cn(
                      'ring-background absolute top-6 -left-6 size-[11px] rounded-full ring-4',
                      i === 0 ? 'bg-primary' : 'bg-muted-foreground/40'
                    )}
                  />
                  <Card className="overflow-hidden">
                    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="text-foreground truncate text-sm font-medium">{label}</p>
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          {formatRelative(v.createdAt)}
                          {v.createdBy && ` by ${v.createdBy.name}`} · {v.endpointCount} endpoint
                          {v.endpointCount === 1 ? '' : 's'}
                        </p>
                      </div>
                      {canManage && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRestore(v.id, label)}
                          disabled={restoring}
                        >
                          <RotateCcw /> Restore
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? 'Hide the snapshot' : 'Show the snapshot'}
                        onClick={() => setExpandedId(isExpanded ? null : v.id)}
                      >
                        <ChevronDown
                          className={cn('transition-transform', isExpanded && 'rotate-180')}
                        />
                      </Button>
                    </div>
                    {isExpanded && (
                      <div className="animate-in fade-in slide-in-from-top-1 bg-muted/40 border-t px-4 pb-4 duration-200">
                        <SnapshotPreview projectId={projectId} versionId={v.id} />
                      </div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ol>
        )}

        <LoadMore
          hasMore={hasNextPage}
          isFetching={isFetchingNextPage}
          onLoadMore={() => fetchNextPage()}
          label="Load older snapshots"
        />
      </Section>
    </div>
  );
}
