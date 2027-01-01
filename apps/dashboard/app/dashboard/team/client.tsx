'use client';

import Link from 'next/link';
import { ChevronRight, Share2 } from 'lucide-react';
import { useMyMemberships } from '@/query/teams';
import { EntityIcon } from '@/components/layout/entity-icon';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Page, PageHeader } from '@/components/layout/page';
import { RoleBadge } from '@/components/layout/role-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

export default function MembershipsClient() {
  const { data: memberships = [], isLoading, error } = useMyMemberships();

  return (
    <Page>
      <PageHeader
        title="Memberships"
        description="Your own projects and the ones you were invited to, with your role. Team projects are under Teams."
      />
      {isLoading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <Alert variant="destructive">{error.message}</Alert>
      ) : memberships.length === 0 ? (
        <EmptyState
          icon={Share2}
          title="No memberships yet"
          description="Create a project, or ask someone to invite you to theirs."
          action={
            <Button nativeButton={false} render={<Link href="/dashboard/projects" />}>
              Go to projects
            </Button>
          }
        />
      ) : (
        <Card className="stagger divide-y overflow-hidden">
          {memberships.map((m) => (
            <Link
              key={m.id}
              href={`/dashboard/projects/${m.project.id}`}
              className="group hover:bg-muted/50 focus-visible:bg-muted/50 flex items-center gap-3 px-4 py-3 outline-hidden transition-colors"
            >
              <EntityIcon name={m.project.name} className="size-9" />
              <span className="min-w-0 flex-1">
                <span className="text-foreground block truncate text-sm font-medium">
                  {m.project.name}
                </span>
                <span className="text-muted-foreground block truncate font-mono text-xs">
                  /{m.project.slug}
                </span>
              </span>
              <RoleBadge role={m.role} />
              <ChevronRight className="text-muted-foreground/60 size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
        </Card>
      )}
    </Page>
  );
}
