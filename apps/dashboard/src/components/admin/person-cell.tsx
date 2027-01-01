import { PersonAvatar } from '@/components/layout/person-avatar';

/** Picture, name and email of an account. */
export function PersonCell({ name, email }: { name?: string | null; email?: string | null }) {
  if (!name && !email) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <PersonAvatar name={name ?? email ?? ''} className="size-8" />
      <div className="min-w-0">
        <p className="text-foreground truncate font-medium">{name ?? '—'}</p>
        {email && <p className="text-muted-foreground truncate text-xs">{email}</p>}
      </div>
    </div>
  );
}
