import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** One number with its name. `value` undefined = still loading. */
export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  href,
}: {
  label: string;
  value: ReactNode | undefined;
  note?: ReactNode;
  icon: LucideIcon;
  href?: string;
}) {
  const card = (
    <Card data-lift className="group/stat relative h-full gap-3 overflow-hidden p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-sm">{label}</span>
        <Icon className="text-muted-foreground/70 group-hover/stat:text-primary size-4 shrink-0 transition-colors" />
      </div>
      {value === undefined ? (
        <Skeleton className="h-8 w-16" />
      ) : (
        <p className="text-foreground animate-in fade-in slide-in-from-bottom-2 text-3xl leading-8 font-semibold tracking-tight duration-500">
          {value}
        </p>
      )}
      {note !== undefined && <p className="text-muted-foreground min-h-4 text-xs">{note}</p>}
    </Card>
  );
  return href ? (
    <Link href={href} className="rounded-xl outline-hidden">
      {card}
    </Link>
  ) : (
    card
  );
}
