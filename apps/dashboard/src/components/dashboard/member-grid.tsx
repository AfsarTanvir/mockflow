import Link from 'next/link';
import { Users } from 'lucide-react';
import { PersonAvatar } from '@/components/layout/person-avatar';
import { RoleBadge } from '@/components/layout/role-badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

export interface MemberGridItem {
  profileId: string;
  displayName: string;
  avatarUrl: string | null;
  role?: string | null;
  subtitle?: string | null;
}

/** Grid of member cards; each links to that member's company profile. */
export function MemberGrid({ slug, members }: { slug: string; members: MemberGridItem[] }) {
  if (members.length === 0) return <EmptyState icon={Users} title="No members yet" />;
  return (
    <div className="stagger grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
      {members.map((m) => (
        <Link
          key={m.profileId}
          href={`/companies/${slug}/members/${m.profileId}`}
          className="min-w-0 rounded-xl outline-hidden"
        >
          <Card className="h-full flex-row items-center gap-3 p-4">
            <PersonAvatar name={m.displayName} src={m.avatarUrl} className="size-10" />
            <div className="min-w-0 flex-1">
              <p className="text-foreground truncate text-sm font-medium">{m.displayName}</p>
              {m.subtitle && (
                <p className="text-muted-foreground truncate text-xs capitalize">{m.subtitle}</p>
              )}
            </div>
            {m.role && <RoleBadge role={m.role} />}
          </Card>
        </Link>
      ))}
    </div>
  );
}
