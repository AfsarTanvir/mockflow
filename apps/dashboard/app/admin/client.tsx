'use client';

import {
  Building2,
  FolderOpen,
  IdCard,
  ScrollText,
  TrendingUp,
  Users,
  UsersRound,
  Zap,
  type LucideIcon,
} from 'lucide-react';

import { useAdminStats } from '@/query/admin';
import { PersonCell } from '@/components/admin/person-cell';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Page, PageHeader, Section } from '@/components/layout/page';
import { StatCard } from '@/components/layout/stat-card';
import { Alert } from '@/components/ui/alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/ui/empty-state';
import { formatRelative } from '@/lib/format';
import type { PlatformStats } from '@/types/admin';

/** The platform's totals, in the order of the menu. */
const STAT_DEFS: {
  key: keyof PlatformStats['counts'];
  label: string;
  icon: LucideIcon;
  href: string;
}[] = [
  { key: 'companies', label: 'Companies', icon: Building2, href: '/admin/companies' },
  { key: 'users', label: 'Users', icon: Users, href: '/admin/users' },
  { key: 'profiles', label: 'Profiles', icon: IdCard, href: '/admin/profiles' },
  { key: 'teams', label: 'Teams', icon: UsersRound, href: '/admin/teams' },
  { key: 'projects', label: 'Projects', icon: FolderOpen, href: '/admin/projects' },
  { key: 'endpoints', label: 'Endpoints', icon: Zap, href: '/admin/endpoints' },
  { key: 'requestLogs', label: 'Request logs', icon: ScrollText, href: '/admin/request-logs' },
];

export function AdminOverviewClient() {
  const { data, isLoading, isError } = useAdminStats();

  return (
    <Page>
      <PageHeader title="Platform overview" description="Totals across every company and user." />

      {isError ? (
        <Alert variant="destructive">The numbers could not be loaded. Refresh to try again.</Alert>
      ) : (
        <>
          <div className="stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {STAT_DEFS.map((stat) => (
              <StatCard
                key={stat.key}
                label={stat.label}
                icon={stat.icon}
                href={stat.href}
                value={data?.counts[stat.key].toLocaleString()}
              />
            ))}
            <StatCard
              label="New users, 7 days"
              icon={TrendingUp}
              value={data?.signupsLast7d.toLocaleString()}
            />
          </div>

          <Section title="Newest users">
            {isLoading ? (
              <ListSkeleton rows={4} rowClassName="h-14" />
            ) : data && data.recentUsers.length > 0 ? (
              <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>User</TableHead>
                      <TableHead className="text-right">Joined</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.recentUsers.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell>
                          <PersonCell name={u.name} email={u.email} />
                        </TableCell>
                        <TableCell className="text-muted-foreground text-right whitespace-nowrap">
                          {formatRelative(u.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <EmptyState title="No one has signed up yet" />
            )}
          </Section>
        </>
      )}
    </Page>
  );
}
