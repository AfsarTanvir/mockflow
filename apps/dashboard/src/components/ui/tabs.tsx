'use client';

import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A row of underlined tabs. The caller renders the open tab's content. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly { value: T; label: string; icon?: LucideIcon; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="no-scrollbar -mx-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
      <div role="tablist" aria-label={label} className="flex w-max gap-1">
        {tabs.map(({ value: v, label: text, icon: Icon, count }) => {
          const active = v === value;
          return (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(v)}
              className={tabClass(active)}
            >
              {Icon && <Icon className="size-4" />}
              {text}
              {count !== undefined && (
                <span className="bg-muted text-muted-foreground rounded-full px-1.5 text-xs tabular-nums">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Also used by tabs that are links (team-subnav). */
export const tabClass = (active: boolean) =>
  cn(
    'relative flex items-center gap-2 rounded-t-lg px-3 py-2.5 text-sm font-medium outline-hidden transition-colors focus-visible:bg-muted',
    'after:bg-primary after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:transition-[opacity,scale] after:duration-300',
    active
      ? 'text-foreground after:scale-x-100 after:opacity-100'
      : 'text-muted-foreground hover:text-foreground after:scale-x-0 after:opacity-0'
  );
