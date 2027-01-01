'use client';

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Scrolls a row of tabs sideways until the open one shows: on a phone they don't all fit. */
export function useOpenTabInView<T extends HTMLElement>(open: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const row = ref.current;
    const tab = row?.querySelector<HTMLElement>('[aria-selected=true], [aria-current=page]');
    if (!row || !tab) return;
    const space = (row.clientWidth - tab.offsetWidth) / 2;
    row.scrollLeft += tab.getBoundingClientRect().left - row.getBoundingClientRect().left - space;
  }, [open]);
  return ref;
}

/** A row of underlined tabs. The open tab's content goes in a TabPanel with the same `id`. */
export function Tabs<T extends string>({
  id,
  tabs,
  value,
  onChange,
  label,
}: {
  id: string;
  tabs: readonly { value: T; label: string; icon?: LucideIcon; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const row = useOpenTabInView<HTMLDivElement>(value);

  /** Arrow keys, Home and End move between the tabs; only the open one is in the Tab order. */
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const at = tabs.findIndex((t) => t.value === value);
    const to = {
      ArrowRight: (at + 1) % tabs.length,
      ArrowLeft: (at - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onChange(tabs[to].value);
    e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[to]?.focus();
  }

  return (
    <div ref={row} className="no-scrollbar -mx-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex w-max gap-1">
        {tabs.map(({ value: v, label: text, icon: Icon, count }) => {
          const active = v === value;
          return (
            <button
              key={v}
              type="button"
              role="tab"
              id={`${id}-tab-${v}`}
              aria-controls={active ? `${id}-panel` : undefined}
              tabIndex={active ? 0 : -1}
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

export function TabPanel({
  id,
  value,
  className,
  children,
}: {
  id: string;
  value: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={`${id}-panel`}
      aria-labelledby={`${id}-tab-${value}`}
      className={className}
    >
      {children}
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
