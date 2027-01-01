'use client';

import Link from 'next/link';
import {
  Building2,
  FolderOpen,
  LayoutDashboard,
  Settings,
  UserRound,
  Users,
  UsersRound,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useMyCompanies } from '@/query/companies';
import { Page, PageHeader } from '@/components/layout/page';
import { PersonAvatar } from '@/components/layout/person-avatar';
import { RoleBadge } from '@/components/layout/role-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkTabs } from '@/components/ui/link-tabs';
import { Skeleton } from '@/components/ui/skeleton';

/** Header (logo, name, your role) and tabs shared by a company's main pages. */
export function CompanyPage({
  slug,
  actions,
  children,
}: {
  slug: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { data: memberships, error } = useMyCompanies();
  const me = memberships?.find((m) => m.company.slug === slug);

  if (error && !memberships) {
    return (
      <Page>
        <Alert variant="destructive">{error.message}</Alert>
      </Page>
    );
  }

  if (memberships && !me) {
    return (
      <Page>
        <EmptyState
          icon={Building2}
          title="You're not a member of this company"
          action={
            <Button nativeButton={false} render={<Link href="/dashboard" />}>
              Back to dashboard
            </Button>
          }
        />
      </Page>
    );
  }

  const isAdmin = me?.profile.role === 'owner' || me?.profile.role === 'admin';
  const base = `/companies/${slug}`;

  return (
    <Page>
      <PageHeader
        media={
          <PersonAvatar
            name={me?.company.name ?? ''}
            src={me?.company.logoUrl ?? me?.company.avatarUrl}
            className="size-12 rounded-2xl *:rounded-2xl after:rounded-2xl"
          />
        }
        title={me?.company.name ?? <Skeleton className="h-7 w-48" />}
        description={
          me && (
            <span className="flex items-center gap-2">
              You are <RoleBadge role={me.profile.role} />
            </span>
          )
        }
        actions={actions}
      />
      <LinkTabs
        label="Company pages"
        tabs={[
          { href: base, label: 'Overview', icon: LayoutDashboard, exact: true },
          { href: `${base}/members`, label: 'Members', icon: Users },
          { href: `${base}/teams`, label: 'Teams', icon: UsersRound },
          ...(isAdmin
            ? [
                { href: `${base}/projects`, label: 'Projects', icon: FolderOpen },
                { href: `${base}/settings`, label: 'Settings', icon: Settings },
              ]
            : []),
          { href: `${base}/me`, label: 'My profile', icon: UserRound },
        ]}
      />
      {children}
    </Page>
  );
}
