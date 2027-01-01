import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

export function initialsOf(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || '?'
  );
}

/** Someone's picture, or their initials. Size with `className` (size-8, size-16 …). */
export function PersonAvatar({
  name,
  src,
  className,
}: {
  name: string;
  src?: string | null;
  className?: string;
}) {
  return (
    <Avatar className={cn('size-9 shrink-0', className)}>
      <AvatarImage src={src ?? undefined} alt="" />
      <AvatarFallback className="from-primary/20 to-info/15 text-primary bg-linear-to-br text-xs font-semibold">
        {initialsOf(name)}
      </AvatarFallback>
    </Avatar>
  );
}
