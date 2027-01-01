'use client';

import { useState } from 'react';

import { useAdminImpersonations } from '@/query/admin';
import { AdminListView, type Column } from '@/components/admin/admin-list-view';
import { Page, PageHeader } from '@/components/layout/page';
import { PersonCell } from '@/components/admin/person-cell';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDateTime } from '@/lib/format';
import type { AdminImpersonation } from '@/types/admin';

const columns: Column<AdminImpersonation>[] = [
  {
    header: 'Admin',
    cell: ({ admin }) => <PersonCell name={admin.name ?? 'Deleted account'} email={admin.email} />,
  },
  {
    header: 'Signed in as',
    cell: ({ target }) => (
      <PersonCell name={target.name ?? 'Deleted account'} email={target.email} />
    ),
  },
  {
    header: 'IP address',
    className: 'w-0 whitespace-nowrap',
    cell: (l) => <span className="text-muted-foreground font-mono text-xs">{l.ip}</span>,
  },
  {
    header: 'When',
    className: 'w-0 text-right whitespace-nowrap',
    cell: (l) => (
      <time dateTime={l.createdAt} className="text-muted-foreground">
        {formatDateTime(l.createdAt)}
      </time>
    ),
  },
];

export function AdminImpersonationsClient() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 300);

  const { data, isLoading, isError, error } = useAdminImpersonations({
    page,
    perPage: 20,
    search: search || undefined,
  });

  return (
    <Page>
      <PageHeader
        title="Impersonations"
        description="Every time a platform admin signed in as someone else, newest first."
      />
      <AdminListView
        columns={columns}
        rows={data?.data}
        meta={data?.meta}
        isLoading={isLoading}
        isError={isError}
        errorMessage={error?.message}
        onPageChange={setPage}
        rowKey={(l) => l.id}
        search={searchInput}
        onSearchChange={(v) => {
          setSearchInput(v);
          setPage(1);
        }}
        searchPlaceholder="Search by email or IP address…"
        emptyTitle={search ? 'Nothing matches' : 'No impersonations yet'}
        emptyDescription={
          search
            ? 'Try a different search term.'
            : 'They show up here once an admin uses Impersonate on the Users page.'
        }
      />
    </Page>
  );
}
