import { cn } from '@/lib/utils';

/** An HTTP status: a dot for its class (2xx, 3xx, 4xx, 5xx) and the number. */
export function StatusCode({ code, className }: { code: number; className?: string }) {
  return (
    <span
      className={cn(
        'text-foreground inline-flex shrink-0 items-center gap-1.5 font-mono text-xs tabular-nums',
        className
      )}
    >
      <span
        aria-hidden
        className={cn(
          'size-1.5 rounded-full',
          code >= 500
            ? 'bg-destructive'
            : code >= 400
              ? 'bg-warning'
              : code >= 300
                ? 'bg-info'
                : 'bg-success'
        )}
      />
      {code}
    </span>
  );
}
