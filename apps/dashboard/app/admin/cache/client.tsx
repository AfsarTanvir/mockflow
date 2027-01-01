'use client';

import { useState } from 'react';
import { Database, Eye, Gauge, KeyRound, Trash2, X } from 'lucide-react';

import { StatCard } from '@/components/layout/stat-card';
import { Page, PageHeader, Section } from '@/components/layout/page';
import { AdminListView, type Column } from '@/components/admin/admin-list-view';
import { CacheScopeCard } from '@/components/admin/cache-scope-card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useConfirm } from '@/providers/ConfirmProvider';
import { cn } from '@/lib/utils';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
  useAdminCacheEntry,
  useAdminCacheKeys,
  useAdminCacheOverview,
  useAdminDeleteCacheKey,
  useAdminDeleteCacheSection,
  useAdminFlushCache,
} from '@/query/admin/cache';
import type { CacheKeyInfo } from '@/types/admin';

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTtl(ttl: number): string {
  if (ttl === -1) return 'no expiry';
  if (ttl < 0) return '—';
  if (ttl < 60) return `${ttl}s`;
  if (ttl < 3600) return `${Math.round(ttl / 60)}m`;
  return `${Math.round(ttl / 3600)}h`;
}

export function AdminCacheClient() {
  const confirm = useConfirm();
  const [section, setSection] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 300);
  const [page, setPage] = useState(1);
  const [viewKey, setViewKey] = useState<string | null>(null);

  const { data: overview, isLoading: overviewLoading } = useAdminCacheOverview();
  const loaded = overviewLoading ? undefined : true;
  const { data, isLoading, isError } = useAdminCacheKeys({
    section: section === 'all' ? undefined : section,
    search: search || undefined,
    page,
    perPage: 20,
  });
  const { data: entry, isLoading: entryLoading } = useAdminCacheEntry(viewKey);

  const deleteKey = useAdminDeleteCacheKey();
  const deleteSection = useAdminDeleteCacheSection();
  const flush = useAdminFlushCache();

  async function handleFlush() {
    const ok = await confirm({
      title: 'Flush the entire cache?',
      description:
        'Every cached key is removed. Reads simply repopulate from the database — safe, but the cache starts cold.',
      confirmText: 'Flush all',
      destructive: true,
    });
    if (ok) await flush.mutateAsync();
  }

  async function handleClearSection(name: string) {
    const ok = await confirm({
      title: `Clear "${name}"?`,
      description:
        'Removes every key in this section. They repopulate from the database on next read.',
      confirmText: 'Clear section',
      destructive: true,
    });
    if (ok) await deleteSection.mutateAsync(name);
  }

  async function handleDeleteKey(key: string) {
    const ok = await confirm({
      title: 'Delete this key?',
      description: key,
      confirmText: 'Delete',
      destructive: true,
    });
    if (ok) await deleteKey.mutateAsync(key);
  }

  const columns: Column<CacheKeyInfo>[] = [
    { header: 'Key', cell: (r) => <span className="font-mono text-xs">{r.key}</span> },
    {
      header: 'TTL',
      className: 'w-0',
      cell: (r) => <span className="text-xs">{formatTtl(r.ttl)}</span>,
    },
    {
      header: 'Type',
      className: 'w-0',
      cell: (r) => (
        <Badge variant="muted" className="text-[10px]">
          {r.type}
        </Badge>
      ),
    },
    {
      header: 'Size',
      className: 'w-0 text-right',
      cell: (r) => <span className="text-muted-foreground text-xs">{formatBytes(r.size)}</span>,
    },
  ];

  return (
    <Page>
      <PageHeader
        title="Cache"
        description="Stored copies of answers that make mocks fast. Clearing them is safe: they are rebuilt on the next request."
        actions={
          <Button variant="outline" onClick={handleFlush} disabled={flush.isPending}>
            <Trash2 className="size-4" />
            Clear everything
          </Button>
        }
      />

      <div className="stagger grid gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard
          label="Answered from cache, 24 h"
          icon={Gauge}
          value={loaded && `${Math.round((overview?.hitRate ?? 0) * 100)}%`}
          note={loaded && `${overview?.hits ?? 0} hits, ${overview?.misses ?? 0} misses`}
        />
        <StatCard
          label="Keys"
          icon={KeyRound}
          value={loaded && (overview?.totalKeys ?? 0).toLocaleString()}
          note={loaded && `in ${overview?.sections.length ?? 0} sections`}
        />
        <StatCard
          label="Memory"
          icon={Database}
          value={loaded && formatBytes(overview?.totalMemory ?? 0)}
          note={
            loaded && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className={cn(
                    'size-1.5 rounded-full',
                    overview?.connected ? 'bg-success' : 'bg-destructive'
                  )}
                />
                {overview?.connected ? 'Connected' : 'Offline: answers come from the database'}
              </span>
            )
          }
        />
      </div>

      <CacheScopeCard />

      {!!overview?.sections.length && (
        <Section title="Sections">
          <ul className="bg-card divide-y overflow-hidden rounded-xl border shadow-xs">
            {overview.sections.map((s) => (
              <li key={s.name} className="hover:bg-muted/50 flex items-center gap-3 px-4 py-2">
                <button
                  type="button"
                  aria-pressed={section === s.name}
                  onClick={() => {
                    setSection(s.name);
                    setPage(1);
                  }}
                  className="hover:text-primary aria-pressed:text-primary min-w-0 flex-1 truncate text-left font-mono text-[13px] transition-colors"
                >
                  {s.name}
                </button>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {s.keys} {s.keys === 1 ? 'key' : 'keys'} · {formatBytes(s.memory)}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground hover:text-destructive"
                  disabled={s.keys === 0 || deleteSection.isPending}
                  onClick={() => handleClearSection(s.name)}
                >
                  Clear
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Key browser */}
      <Section
        title="Keys"
        action={
          section !== 'all' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSection('all');
                setPage(1);
              }}
            >
              <X className="size-3.5" />
              Only {section}
            </Button>
          )
        }
      >
        {data?.meta.truncated && (
          <p className="text-muted-foreground text-xs">
            Showing the first {data.meta.total} keys (scan capped) — narrow with search or a
            section.
          </p>
        )}
        <AdminListView
          columns={columns}
          rows={data?.data}
          meta={data?.meta}
          isLoading={isLoading}
          isError={isError}
          onPageChange={setPage}
          rowKey={(r) => r.key}
          search={searchInput}
          onSearchChange={(v) => {
            setSearchInput(v);
            setPage(1);
          }}
          searchPlaceholder="Search keys…"
          emptyTitle="No cached keys"
          emptyDescription="Nothing matches this section/search."
          renderActions={(r) => (
            <div className="flex justify-end gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`View ${r.key}`}
                onClick={() => setViewKey(r.key)}
              >
                <Eye className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-destructive"
                aria-label={`Delete ${r.key}`}
                onClick={() => handleDeleteKey(r.key)}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          )}
        />
      </Section>

      {/* Value drawer */}
      <Dialog open={!!viewKey} onOpenChange={(open) => !open && setViewKey(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm break-all">{viewKey}</DialogTitle>
            <DialogDescription>
              {entry
                ? `${entry.type} · ${formatBytes(entry.size)} · TTL ${formatTtl(entry.ttl)}`
                : '…'}
            </DialogDescription>
          </DialogHeader>
          {entryLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <pre className="bg-muted max-h-[60vh] overflow-auto rounded-lg p-3 text-xs">
              {prettyValue(entry?.value)}
            </pre>
          )}
        </DialogContent>
      </Dialog>
    </Page>
  );
}

function prettyValue(value: string | null | undefined): string {
  if (value === null || value === undefined) return '(empty)';
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}
