'use client';

import { useState } from 'react';

import { useAdminProjects } from '@/query/admin';
import { AdminListView, type Column } from '@/components/admin/admin-list-view';
import { EntityCell } from '@/components/admin/entity-cell';
import { Page, PageHeader } from '@/components/layout/page';
import { ClearCacheButton } from '@/components/admin/clear-cache-button';
import { PersonCell } from '@/components/admin/person-cell';
import { Badge } from '@/components/ui/badge';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDate } from '@/lib/format';
import type { AdminProject } from '@/types/admin';

export function AdminProjectsClient() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 300);

  const { data, isLoading, isError, error } = useAdminProjects({
    page,
    perPage: 20,
    search: search || undefined,
  });

  const columns: Column<AdminProject>[] = [
    {
      header: 'Project',
      cell: (p) => <EntityCell name={p.name} slug={p.slug} />,
    },
    { header: 'Owner', cell: (p) => <PersonCell name={p.owner?.name} email={p.owner?.email} /> },
    {
      header: 'Visibility',
      className: 'w-0',
      cell: (p) => (
        <Badge variant={p.isPublic ? 'info' : 'muted'}>{p.isPublic ? 'Public' : 'Private'}</Badge>
      ),
    },
    {
      header: 'Created',
      className: 'w-0 text-right whitespace-nowrap',
      cell: (p) => <span className="text-muted-foreground">{formatDate(p.createdAt)}</span>,
    },
  ];

  return (
    <Page>
      <PageHeader title="Projects" description="Every mock-API project on the platform." />
      <AdminListView
        columns={columns}
        rows={data?.data}
        meta={data?.meta}
        isLoading={isLoading}
        isError={isError}
        errorMessage={error?.message}
        onPageChange={setPage}
        rowKey={(p) => p.id}
        search={searchInput}
        onSearchChange={(v) => {
          setSearchInput(v);
          setPage(1);
        }}
        searchPlaceholder="Search by name or slug…"
        emptyTitle="No projects found"
        renderActions={(p) => <ClearCacheButton scope="project" id={p.id} />}
      />
    </Page>
  );
}
