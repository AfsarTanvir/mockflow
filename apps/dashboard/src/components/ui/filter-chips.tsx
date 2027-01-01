'use client';

import { cn } from '@/lib/utils';

/** A row of round choices, one of which is on: filters, quick values. */
export function FilterChips<T extends string | number | null>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  /** What is being chosen, for screen readers. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-1.5', className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className="text-muted-foreground hover:bg-accent hover:text-foreground aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-foreground focus-visible:ring-ring/50 rounded-full border px-3 py-1 text-xs font-medium outline-hidden transition-colors focus-visible:ring-3"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
