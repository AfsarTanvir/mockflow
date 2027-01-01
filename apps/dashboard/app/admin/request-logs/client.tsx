'use client';

import { useState } from 'react';

import { useAdminRequestLogs } from '@/query/admin';
import { AdminListView, type Column } from '@/components/admin/admin-list-view';
import { Page, PageHeader } from '@/components/layout/page';
import { StatusCode } from '@/components/dashboard/status-code';
import { MethodBadge } from '@/components/dashboard/method-badge';
import { Select } from '@/components/ui/select';
import { formatDateTime } from '@/lib/format';
import type { HttpMethod } from '@/types';
import type { AdminRequestLog } from '@/types/admin';

const METHODS: ('all' | HttpMethod)[] = ['all', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

const PAGE_SIZE = 20;

export function AdminRequestLogsClient() {
  // Logs accept no text search server-side; the method filter drives the list.
  const [method, setMethod] = useState<'all' | HttpMethod>('all');
  // Which of the fetched cursor pages is on screen. Stepping back is free —
  // earlier pages are already cached; stepping forward may fetch one.
  const [pageIndex, setPageIndex] = useState(0);

  const { data, isLoading, isError, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useAdminRequestLogs({
      limit: PAGE_SIZE,
      method: method === 'all' ? undefined : method,
    });

  const pages = data?.pages ?? [];
  const current = pages[pageIndex];

  async function goNext() {
    if (pageIndex + 1 < pages.length) {
      setPageIndex(pageIndex + 1);
      return;
    }
    // Only advance once the new page actually landed, so a failed fetch leaves
    // the view where it was.
    const result = await fetchNextPage();
    if ((result.data?.pages.length ?? 0) > pageIndex + 1) setPageIndex(pageIndex + 1);
  }

  const columns: Column<AdminRequestLog>[] = [
    { header: 'Method', className: 'w-0', cell: (l) => <MethodBadge method={l.method} /> },
    {
      header: 'Path',
      cell: (l) => <span className="text-foreground font-mono text-xs">{l.path}</span>,
    },
    { header: 'Status', className: 'w-0', cell: (l) => <StatusCode code={l.statusCode} /> },
    {
      header: 'Duration',
      className: 'w-0 text-right tabular-nums',
      cell: (l) => <span className="text-muted-foreground">{l.duration} ms</span>,
    },
    {
      header: 'Project',
      cell: (l) => <span className="text-muted-foreground">{l.project?.name ?? '—'}</span>,
    },
    {
      header: 'When',
      className: 'w-0 text-right whitespace-nowrap',
      cell: (l) => <span className="text-muted-foreground">{formatDateTime(l.createdAt)}</span>,
    },
  ];

  return (
    <Page>
      <PageHeader title="Request logs" description="Every call to a mock, newest first." />
      <AdminListView
        columns={columns}
        rows={current?.data}
        isLoading={isLoading}
        isError={isError}
        errorMessage={error?.message}
        cursor={{
          page: pageIndex + 1,
          hasPrev: pageIndex > 0,
          hasNext: pageIndex + 1 < pages.length || hasNextPage,
          isFetching: isFetchingNextPage,
          onPrev: () => setPageIndex((i) => Math.max(0, i - 1)),
          onNext: goNext,
        }}
        rowKey={(l) => l.id}
        emptyTitle="No request logs yet"
        emptyDescription="Traffic to mock endpoints will appear here."
        toolbar={
          <Select
            aria-label="Filter by method"
            className="w-full sm:w-40"
            value={method}
            onChange={(e) => {
              setMethod(e.target.value as 'all' | HttpMethod);
              setPageIndex(0);
            }}
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m === 'all' ? 'All methods' : m}
              </option>
            ))}
          </Select>
        }
      />
    </Page>
  );
}
