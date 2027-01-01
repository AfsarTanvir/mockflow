'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Zap } from 'lucide-react';
import { useUser } from '@/query/auth';
import { useMyEndpoints } from '@/query/endpoints';
import { MethodBadge } from '@/components/dashboard/method-badge';
import { StatusCode } from '@/components/dashboard/status-code';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Page, PageHeader } from '@/components/layout/page';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadMore } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { cn } from '@/lib/utils';
import type { EndpointWithProject, HttpMethod, User } from '@/types';

const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** The path a mock request uses: /mock/<slug><basePath><path> ("/" = no base path). */
function mockPath(e: EndpointWithProject) {
  const base = e.project.basePath === '/' ? '' : e.project.basePath;
  return `/mock/${e.project.slug}${base}${e.path}`;
}

export default function EndpointsClient({ initialUser }: { initialUser: User }) {
  const { data: user } = useUser({ initialData: initialUser });
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState<HttpMethod | null>(null);
  const q = useDebouncedValue(search.trim());
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } = useMyEndpoints(
    { search: q || undefined, method: method ?? undefined }
  );

  if (!user) return null;

  const endpoints = data?.pages.flatMap((page) => page.data) ?? [];
  const filtering = !!search || !!q || !!method;

  return (
    <Page>
      <PageHeader
        title="Endpoints"
        description="Every mock endpoint in your projects. Open one to edit it in its project."
      />

      {(endpoints.length > 0 || filtering) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by method, path or project…"
          />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by method">
            {[null, ...METHODS].map((m) => (
              <button
                key={m ?? 'all'}
                type="button"
                aria-pressed={method === m}
                onClick={() => setMethod(m)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  method === m
                    ? 'border-primary/40 bg-primary/10 text-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                )}
              >
                {m ?? 'All'}
              </button>
            ))}
          </div>
        </div>
      )}

      {isLoading ? (
        <ListSkeleton rows={6} />
      ) : error && !data ? (
        <Alert variant="destructive">{error.message}</Alert>
      ) : endpoints.length === 0 && !filtering ? (
        <EmptyState
          icon={Zap}
          title="No endpoints yet"
          description="Endpoints live in a project: open one and add the first."
          action={
            <Button nativeButton={false} render={<Link href="/dashboard/projects" />}>
              Go to projects
            </Button>
          }
        />
      ) : endpoints.length === 0 ? (
        <p className="text-muted-foreground py-10 text-center text-sm">
          No endpoints match your search.
        </p>
      ) : (
        <Card className="stagger divide-y overflow-hidden">
          {endpoints.map((e) => (
            <Link
              key={e.id}
              href={`/dashboard/projects/${e.project.id}`}
              className="group hover:bg-muted/50 focus-visible:bg-muted/50 flex min-w-0 items-center gap-3 px-4 py-3 outline-hidden transition-colors sm:gap-4"
            >
              <MethodBadge method={e.method} />
              <span className="min-w-0 flex-1">
                <span className="text-foreground block font-mono text-[13px] break-all">
                  {mockPath(e)}
                </span>
                <span className="text-muted-foreground block truncate text-xs">
                  {e.project.name}
                </span>
              </span>
              {!e.isActive && <Badge variant="muted">Off</Badge>}
              <StatusCode code={e.statusCode} />
              <ChevronRight className="text-muted-foreground/60 size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
        </Card>
      )}

      {data && error && <Alert variant="destructive">{error.message}</Alert>}
      <LoadMore
        hasMore={hasNextPage}
        isFetching={isFetchingNextPage}
        onLoadMore={() => fetchNextPage()}
        label="Load more endpoints"
      />
    </Page>
  );
}
