'use client';

import type { ReactNode } from 'react';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { CursorPagination, Pagination, type PageMeta } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  /** Applied to both the header and body cells (alignment, width, etc.). */
  className?: string;
}

/**
 * Keyset-paged footer, for the lists whose table is unbounded and append-only
 * (request logs). No total and no jump-to-page — just a step either way.
 */
export interface CursorNav {
  /** 1-based, display only. */
  page: number;
  hasPrev: boolean;
  hasNext: boolean;
  isFetching: boolean;
  onPrev: () => void;
  onNext: () => void;
}

interface AdminListViewProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  rowKey: (row: T) => string;
  /** Offset paging — pass with `onPageChange`. Mutually exclusive with `cursor`. */
  meta?: PageMeta;
  onPageChange?: (page: number) => void;
  /** Keyset paging. Mutually exclusive with `meta`/`onPageChange`. */
  cursor?: CursorNav;
  /** When provided, a search box is rendered and wired to these handlers. */
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  /** Extra filter controls rendered in the toolbar (right of the search box). */
  toolbar?: ReactNode;
  /** Optional trailing actions column. */
  renderActions?: (row: T) => ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function AdminListView<T>({
  columns,
  rows,
  isLoading,
  isError,
  errorMessage,
  rowKey,
  meta,
  onPageChange,
  cursor,
  search,
  onSearchChange,
  searchPlaceholder = 'Search…',
  toolbar,
  renderActions,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
}: AdminListViewProps<T>) {
  const colCount = columns.length + (renderActions ? 1 : 0);
  const showToolbar = Boolean(onSearchChange) || Boolean(toolbar);

  return (
    <div className="space-y-4">
      {showToolbar && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {onSearchChange && (
            <SearchInput
              value={search ?? ''}
              onChange={onSearchChange}
              placeholder={searchPlaceholder}
            />
          )}
          {toolbar && <div className="flex items-center gap-2 sm:ml-auto">{toolbar}</div>}
        </div>
      )}

      <div className="bg-card animate-in fade-in overflow-hidden rounded-xl border shadow-xs duration-300">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((c, i) => (
                <TableHead key={i} className={c.className}>
                  {c.header}
                </TableHead>
              ))}
              {renderActions && (
                <TableHead className="w-0 text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 6 }).map((_, r) => (
                <TableRow key={`s-${r}`} className="hover:bg-transparent">
                  {Array.from({ length: colCount }).map((__, c) => (
                    <TableCell key={c}>
                      <Skeleton className="h-4 w-full max-w-[160px]" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}

            {!isLoading && isError && (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={colCount}
                  className="text-destructive py-10 text-center text-sm"
                >
                  {errorMessage ?? 'Failed to load data.'}
                </TableCell>
              </TableRow>
            )}

            {!isLoading &&
              !isError &&
              rows?.map((row) => (
                <TableRow key={rowKey(row)}>
                  {columns.map((c, i) => (
                    <TableCell key={i} className={cn(c.className)}>
                      {c.cell(row)}
                    </TableCell>
                  ))}
                  {renderActions && (
                    <TableCell className="text-right whitespace-nowrap">
                      {renderActions(row)}
                    </TableCell>
                  )}
                </TableRow>
              ))}
          </TableBody>
        </Table>

        {!isLoading && !isError && rows && rows.length === 0 && (
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            className="rounded-none border-0"
          />
        )}
      </div>

      {rows && rows.length > 0 && meta && onPageChange && (
        <Pagination meta={meta} onPageChange={onPageChange} />
      )}

      {rows && rows.length > 0 && cursor && (
        <CursorPagination
          page={cursor.page}
          shown={rows.length}
          hasPrev={cursor.hasPrev}
          hasNext={cursor.hasNext}
          isFetching={cursor.isFetching}
          onPrev={cursor.onPrev}
          onNext={cursor.onNext}
        />
      )}
    </div>
  );
}
