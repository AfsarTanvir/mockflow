'use client';

import { useState } from 'react';
import type { Overview } from '@/types';
import { cn } from '@/lib/utils';

/** The next "round" number, so the axis reads 0 / 20 / 40 and not 0 / 18.5 / 37. */
function niceMax(n: number) {
  if (n <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 5, 8, 10].map((m) => m * p).find((m) => m >= n)!;
}

const day = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00`).toLocaleDateString(undefined, options);

/** Requests per day, with the failed ones (4xx/5xx) on top of the answered ones. */
export function TrafficChart({ traffic }: { traffic: Overview['traffic'] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...traffic.map((t) => t.requests)));
  const shown = active === null ? null : traffic[active];

  function onKeyDown(e: React.KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setActive((i) => Math.min(traffic.length - 1, Math.max(0, (i ?? traffic.length) + step)));
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="text-muted-foreground mb-4 flex items-center gap-4 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="bg-chart-1 size-2.5 rounded-[3px]" /> Answered
        </span>
        <span className="flex items-center gap-1.5">
          <span className="bg-chart-2 size-2.5 rounded-[3px]" /> Failed (4xx, 5xx)
        </span>
      </div>

      <div
        role="group"
        aria-label="Requests per day. Use the left and right arrow keys to read each day."
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
        className="focus-visible:ring-ring/50 relative flex min-h-48 flex-1 rounded-md outline-hidden focus-visible:ring-3"
      >
        <div className="text-muted-foreground flex w-8 shrink-0 flex-col justify-between pb-6 text-[11px] leading-none tabular-nums">
          {[max, max / 2, 0].map((t) => (
            <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">
              {t.toLocaleString(undefined, { notation: 'compact' })}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
          >
            <span className="bg-border h-px" />
            <span className="bg-border h-px" />
            <span className="bg-border h-px" />
          </div>
          <div className="absolute inset-0 flex">
            {traffic.map((t, i) => {
              const ok = t.requests - t.errors;
              return (
                <div
                  key={t.date}
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                  className={cn(
                    'flex min-w-0 flex-1 flex-col items-center rounded-md transition-colors',
                    active === i && 'bg-muted/70'
                  )}
                >
                  <div
                    className="grow-up flex w-full max-w-6 flex-1 flex-col justify-end gap-[2px] px-[3px]"
                    style={{ animationDelay: `${i * 30}ms` }}
                  >
                    {t.errors > 0 && (
                      <span
                        className="bg-chart-2 w-full rounded-t-[4px]"
                        style={{ height: `${(t.errors / max) * 100}%`, minHeight: 3 }}
                      />
                    )}
                    {ok > 0 && (
                      <span
                        className={cn('bg-chart-1 w-full', t.errors === 0 && 'rounded-t-[4px]')}
                        style={{ height: `${(ok / max) * 100}%`, minHeight: 3 }}
                      />
                    )}
                  </div>
                  <span
                    className={cn(
                      'text-muted-foreground flex h-6 items-end text-[11px] leading-none whitespace-nowrap',
                      // Every second day, counted back from today, so labels never touch.
                      (traffic.length - 1 - i) % 2 === 1 && 'invisible',
                      active === i && 'text-foreground'
                    )}
                  >
                    {day(t.date, { day: 'numeric' })}
                  </span>
                </div>
              );
            })}
          </div>

          {shown && active !== null && (
            <div
              role="status"
              className="bg-popover text-popover-foreground pointer-events-none absolute -top-2 z-10 min-w-36 rounded-lg border px-3 py-2 text-xs shadow-lg"
              style={
                active < traffic.length / 2
                  ? { left: `${((active + 1) / traffic.length) * 100}%` }
                  : { right: `${((traffic.length - active) / traffic.length) * 100}%` }
              }
            >
              <p className="mb-1.5 font-medium">
                {day(shown.date, { weekday: 'short', month: 'short', day: 'numeric' })}
              </p>
              <p className="text-muted-foreground flex items-center gap-1.5">
                <span className="bg-chart-1 size-2 rounded-[2px]" /> Answered
                <span className="text-foreground ml-auto pl-3 tabular-nums">
                  {(shown.requests - shown.errors).toLocaleString()}
                </span>
              </p>
              <p className="text-muted-foreground mt-1 flex items-center gap-1.5">
                <span className="bg-chart-2 size-2 rounded-[2px]" /> Failed
                <span className="text-foreground ml-auto pl-3 tabular-nums">
                  {shown.errors.toLocaleString()}
                </span>
              </p>
            </div>
          )}
        </div>
      </div>

      <table className="sr-only">
        <caption>Requests per day</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Answered</th>
            <th>Failed</th>
          </tr>
        </thead>
        <tbody>
          {traffic.map((t) => (
            <tr key={t.date}>
              <td>{day(t.date, { dateStyle: 'medium' })}</td>
              <td>{t.requests - t.errors}</td>
              <td>{t.errors}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
