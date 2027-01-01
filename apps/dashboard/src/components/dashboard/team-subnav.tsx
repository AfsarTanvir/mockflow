import { FolderOpen, Users } from 'lucide-react';
import { LinkTabs } from '@/components/ui/link-tabs';

/** Tabs shared across a team's sub-pages (members, projects). */
export function TeamSubnav({ slug, teamSlug }: { slug: string; teamSlug: string }) {
  const base = `/companies/${slug}/teams/${teamSlug}`;
  return (
    <LinkTabs
      label="Team pages"
      tabs={[
        { href: `${base}/members`, label: 'Members', icon: Users },
        { href: `${base}/projects`, label: 'Projects', icon: FolderOpen },
      ]}
    />
  );
}
