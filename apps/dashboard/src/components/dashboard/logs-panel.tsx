'use client';

import { ScrollText } from 'lucide-react';
import { useRequestLogs } from '@/query/logs';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadMore } from '@/components/ui/pagination';
import { formatDateTime, formatRelative } from '@/lib/format';
import type { Project } from '@/types';
import { MethodBadge } from './method-badge';
import { StatusCode } from './status-code';

export function LogsPanel({ project }: { project: Project }) {
  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = useRequestLogs(
    project.id
  );
  const logs = data?.pages.flatMap((page) => page.data) ?? [];

  if (!project.settings.log_requests) {
    return (
      <EmptyState
        icon={ScrollText}
        title="Logging is off for this project"
        description="Switch on “Log requests” in Settings to record every call to your mocks."
      />
    );
  }

  if (isLoading) return <ListSkeleton rows={8} rowClassName="h-11" />;

  if (logs.length === 0) {
    return (
      <EmptyState
        icon={ScrollText}
        title="No requests yet"
        description="Call one of this project's endpoints and it shows up here."
      />
    );
  }

  return (
    <>
      <Card className="stagger divide-y overflow-hidden">
        {logs.map((log) => (
          <div
            key={log.id}
            className="hover:bg-muted/50 flex items-center gap-3 px-4 py-2.5 transition-colors sm:gap-4"
          >
            <MethodBadge method={log.method} />
            <p className="text-foreground min-w-0 flex-1 truncate font-mono text-[13px]">
              {log.path}
            </p>
            <StatusCode code={log.statusCode} />
            <span className="text-muted-foreground w-14 shrink-0 text-right text-xs tabular-nums">
              {log.duration} ms
            </span>
            <time
              dateTime={log.createdAt}
              title={formatDateTime(log.createdAt)}
              className="text-muted-foreground hidden w-28 shrink-0 text-right text-xs sm:block"
            >
              {formatRelative(log.createdAt)}
            </time>
          </div>
        ))}
      </Card>

      <LoadMore
        hasMore={hasNextPage}
        isFetching={isFetchingNextPage}
        onLoadMore={() => fetchNextPage()}
        label="Load older requests"
      />
    </>
  );
}
