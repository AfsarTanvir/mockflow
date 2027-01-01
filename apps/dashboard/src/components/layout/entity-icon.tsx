import { cn } from '@/lib/utils';

/** Same name, same colour, on every page. */
function hue(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

/** Coloured tile with initials, for things without a picture (projects, teams). */
export function EntityIcon({
  name,
  color,
  className,
}: {
  name: string;
  /** Chosen colour (teams have one); else derived from the name. */
  color?: string | null;
  className?: string;
}) {
  const base = color ?? `oklch(0.62 0.17 ${hue(name)})`;
  const initials = name
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-xl border text-xs font-semibold',
        className
      )}
      style={{
        background: `linear-gradient(135deg, color-mix(in oklab, ${base} 24%, transparent), color-mix(in oklab, ${base} 9%, transparent))`,
        borderColor: `color-mix(in oklab, ${base} 28%, transparent)`,
        color: `color-mix(in oklab, ${base} 62%, var(--foreground))`,
      }}
    >
      {initials}
    </span>
  );
}
