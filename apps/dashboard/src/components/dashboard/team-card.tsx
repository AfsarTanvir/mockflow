import Link from 'next/link';
import { Building2, FolderOpen, Globe, Lock, Users } from 'lucide-react';
import { EntityIcon } from '@/components/layout/entity-icon';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import type { TeamVisibility, Team } from '@/types';

export function VisibilityBadge({ visibility }: { visibility: TeamVisibility }) {
  if (visibility === 'public') {
    return (
      <Badge variant="success">
        <Globe /> Public
      </Badge>
    );
  }
  if (visibility === 'company_member_only') {
    return (
      <Badge variant="info">
        <Building2 /> Company
      </Badge>
    );
  }
  return (
    <Badge variant="muted">
      <Lock /> Private
    </Badge>
  );
}

/** A team in a grid. */
export function TeamCard({ team, href }: { team: Team; href: string }) {
  return (
    <Link href={href} className="min-w-0 rounded-xl outline-hidden">
      <Card className="h-full gap-4 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <EntityIcon name={team.name} color={team.color} />
          <div className="min-w-0 flex-1">
            <p className="text-foreground truncate text-sm font-semibold">{team.name}</p>
            <p className="text-muted-foreground line-clamp-2 text-xs">
              {team.description || 'No description'}
            </p>
          </div>
          <VisibilityBadge visibility={team.visibility} />
        </div>
        <div className="text-muted-foreground mt-auto flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1">
            <Users className="size-3.5" /> {team.totalMember} member
            {team.totalMember === 1 ? '' : 's'}
          </span>
          <span className="flex items-center gap-1">
            <FolderOpen className="size-3.5" /> {team.totalProject} project
            {team.totalProject === 1 ? '' : 's'}
          </span>
        </div>
      </Card>
    </Link>
  );
}
