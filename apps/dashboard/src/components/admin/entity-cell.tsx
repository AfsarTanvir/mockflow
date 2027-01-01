import { EntityIcon } from '@/components/layout/entity-icon';

/** Coloured initials, name and slug of a company, team or project. */
export function EntityCell({ name, slug }: { name: string; slug: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <EntityIcon name={name} className="size-8 rounded-lg text-[11px]" />
      <div className="min-w-0">
        <p className="text-foreground truncate font-medium">{name}</p>
        <p className="text-muted-foreground truncate font-mono text-xs">{slug}</p>
      </div>
    </div>
  );
}
