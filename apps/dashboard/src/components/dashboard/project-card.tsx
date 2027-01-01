import Link from 'next/link';
import { Globe, Lock, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { EntityIcon } from '@/components/layout/entity-icon';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import type { Project } from '@/types';

/** A project in a grid. The whole card is the link; `action` sits above it. */
export function ProjectCard({
  project,
  href = `/dashboard/projects/${project.id}`,
  endpoints,
  team,
  action,
}: {
  project: Project;
  href?: string;
  /** How many endpoints it has, when known. */
  endpoints?: number;
  /** Name of the team that owns it. */
  team?: string;
  action?: ReactNode;
}) {
  const role = project.userRole && project.userRole !== 'owner' ? project.userRole : null;
  return (
    <Card data-lift className="group relative gap-4 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <EntityIcon name={project.name} />
        <div className="min-w-0 flex-1">
          <h3 className="text-foreground truncate text-sm font-semibold">
            <Link
              href={href}
              className="outline-hidden after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
            >
              {project.name}
            </Link>
          </h3>
          <p className="text-muted-foreground truncate font-mono text-xs">/{project.slug}</p>
        </div>
        {action && <div className="relative z-10 -mt-1 -mr-1 shrink-0">{action}</div>}
      </div>
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        {endpoints !== undefined && (
          <span className="flex items-center gap-1">
            <Zap className="size-3.5" />
            {endpoints} endpoint{endpoints === 1 ? '' : 's'}
          </span>
        )}
        <span className="flex items-center gap-1">
          {project.isPublic ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
          {project.isPublic ? 'Public' : 'Private'}
        </span>
        {team && (
          <Badge variant="muted" className="ml-auto max-w-32">
            <span className="truncate">{team}</span>
          </Badge>
        )}
        {role && (
          <Badge variant="muted" className="ml-auto capitalize">
            {role}
          </Badge>
        )}
      </div>
    </Card>
  );
}
