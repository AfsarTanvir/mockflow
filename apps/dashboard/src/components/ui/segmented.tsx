'use client';

import { cn } from '@/lib/utils';

/** A small switch between a few options, one of which is always on. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** What is being chosen, for screen readers. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="bg-muted inline-flex gap-1 rounded-lg p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className="text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground focus-visible:ring-ring/50 rounded-md px-3 py-1.5 text-xs font-medium outline-hidden transition-colors focus-visible:ring-3 aria-pressed:shadow-xs"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
