import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

/** The first characters of the first two words; an emoji counts as one. */
export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).slice(0, 2);
  return words.map((w) => Array.from(w)[0]?.toUpperCase() ?? '').join('') || '?';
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
