import { Badge } from '@/components/ui/badge';

/** A person's role, in the same colours everywhere (project, team, company, admin). */
export function RoleBadge({ role, className }: { role: string; className?: string }) {
  const tone =
    role === 'owner'
      ? 'primary'
      : role === 'admin'
        ? 'info'
        : role === 'member'
          ? 'success'
          : 'muted';
  return (
    <Badge variant={tone} className={`capitalize ${className ?? ''}`}>
      {role}
    </Badge>
  );
}
