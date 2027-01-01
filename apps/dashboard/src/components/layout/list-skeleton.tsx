import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** Placeholder rows while a list loads. `rowClassName` sets their height. */
export function ListSkeleton({
  rows = 3,
  className,
  rowClassName,
}: {
  rows?: number;
  className?: string;
  rowClassName?: string;
}) {
  return (
    <div role="status" aria-label="Loading" className={cn('grid gap-2', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={cn('h-16 w-full rounded-xl', rowClassName)} />
      ))}
    </div>
  );
}
