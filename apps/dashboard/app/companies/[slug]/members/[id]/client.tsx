'use client';

import { ArrowUpRight, UserRound } from 'lucide-react';
import { useProfile } from '@/query/profiles';
import { Page, PageHeader } from '@/components/layout/page';
import { PersonAvatar } from '@/components/layout/person-avatar';
import { RoleBadge } from '@/components/layout/role-badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

export default function MemberProfileClient({
  slug,
  profileId,
}: {
  slug: string;
  profileId: string;
}) {
  const { data: profile, isLoading, isError } = useProfile(profileId);
  const back = { href: `/companies/${slug}/members`, label: 'Members' };

  if (isLoading) {
    return (
      <Page>
        <PageHeader back={back} title={<Skeleton className="h-7 w-48" />} />
        <Skeleton className="h-40 w-full rounded-xl" />
      </Page>
    );
  }
  if (isError || !profile) {
    return (
      <Page>
        <PageHeader back={back} title="Profile" />
        <EmptyState
          icon={UserRound}
          title="This profile isn't available"
          description="They may have left the company, or keep their profile private."
        />
      </Page>
    );
  }

  const role = 'role' in profile ? profile.role : null;
  const job = [profile.jobTitle, profile.department].filter(Boolean).join(' · ');
  const links = profile.links ?? [];

  return (
    <Page>
      <PageHeader
        back={back}
        media={
          <PersonAvatar
            name={profile.displayName}
            src={profile.avatarUrl}
            className="size-16 **:data-[slot=avatar-fallback]:text-lg"
          />
        }
        title={profile.displayName}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {role && <RoleBadge role={role} />}
            {job}
          </span>
        }
      />
      <Card className="gap-5 p-5 sm:p-6">
        <div>
          <h2 className="text-foreground text-sm font-semibold">About</h2>
          <p className="text-muted-foreground mt-2 max-w-prose text-sm whitespace-pre-line">
            {profile.bio || `${profile.displayName} hasn't written anything yet.`}
          </p>
        </div>
        {links.length > 0 && (
          <div className="flex flex-wrap gap-2 border-t pt-5">
            {links.map((l, i) => (
              <a
                key={i}
                href={l.url}
                target="_blank"
                rel="noreferrer"
                className="hover:border-primary/40 hover:bg-primary/5 text-foreground inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors"
              >
                {l.label} <ArrowUpRight className="text-muted-foreground size-3.5" />
              </a>
            ))}
          </div>
        )}
      </Card>
    </Page>
  );
}
