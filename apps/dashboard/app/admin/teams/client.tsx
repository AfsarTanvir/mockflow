'use client';

import { useState } from 'react';

import { useAdminTeams } from '@/query/admin';
import { AdminListView, type Column } from '@/components/admin/admin-list-view';
import { EntityCell } from '@/components/admin/entity-cell';
import { Page, PageHeader } from '@/components/layout/page';
import { ClearCacheButton } from '@/components/admin/clear-cache-button';
import { Badge } from '@/components/ui/badge';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDate } from '@/lib/format';
import type { AdminTeam } from '@/types/admin';

export function AdminTeamsClient() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 300);

  const { data, isLoading, isError, error } = useAdminTeams({
    page,
    perPage: 20,
    search: search || undefined,
  });

  const columns: Column<AdminTeam>[] = [
    {
      header: 'Team',
      cell: (t) => <EntityCell name={t.name} slug={t.slug} />,
    },
    {
      header: 'Company',
      cell: (t) => <span className="text-muted-foreground">{t.company?.name ?? '—'}</span>,
    },
    {
      header: 'Visibility',
      className: 'w-0',
      cell: (t) => (
        <Badge variant="outline" className="capitalize">
          {t.visibility.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      header: 'Members',
      className: 'w-0 text-right tabular-nums',
      cell: (t) => t.totalMember,
    },
    {
      header: 'Created',
      className: 'w-0 text-right whitespace-nowrap',
      cell: (t) => <span className="text-muted-foreground">{formatDate(t.createdAt)}</span>,
    },
  ];

  return (
    <Page>
      <PageHeader title="Teams" description="Every team across all workspaces." />
      <AdminListView
        columns={columns}
        rows={data?.data}
        meta={data?.meta}
        isLoading={isLoading}
        isError={isError}
        errorMessage={error?.message}
        onPageChange={setPage}
        rowKey={(t) => t.id}
        search={searchInput}
        onSearchChange={(v) => {
          setSearchInput(v);
          setPage(1);
        }}
        searchPlaceholder="Search by name or slug…"
        emptyTitle="No teams found"
        renderActions={(t) => <ClearCacheButton scope="team" id={t.id} />}
      />
    </Page>
  );
}
