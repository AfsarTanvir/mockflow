import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        'bg-card/50 animate-in fade-in zoom-in-98 flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-14 text-center duration-300',
        className
      )}
    >
      {Icon && (
        <div className="from-primary/15 to-info/10 text-primary ring-primary/15 mb-4 flex size-12 items-center justify-center rounded-2xl bg-linear-to-br ring-1">
          <Icon className="size-5" />
        </div>
      )}
      <p className="text-foreground text-base font-semibold">{title}</p>
      {description && <p className="text-muted-foreground mt-1 max-w-sm text-sm">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
