'use client';

import { useEffect, useState } from 'react';
import { MethodBadge } from '@/components/dashboard/method-badge';
import { StatusCode } from '@/components/dashboard/status-code';
import { cn } from '@/lib/utils';
import type { HttpMethod } from '@/types';

interface Call {
  method: HttpMethod;
  path: string;
  status: number;
  ms: number;
  note: string;
  body: string;
}

const CALLS: Call[] = [
  {
    method: 'GET',
    path: '/users/42',
    status: 200,
    ms: 38,
    note: 'New fake data on every call',
    body: `{
  "id": "42",
  "name": "Maya Rahman",
  "email": "maya.rahman@example.com",
  "joined": "2026-03-11T09:14:27Z"
}`,
  },
  {
    method: 'POST',
    path: '/orders',
    status: 201,
    ms: 52,
    note: 'Echoes what the request sent',
    body: `{
  "orderId": "ord_8f21c",
  "items": 3,
  "total": 129.5,
  "status": "confirmed"
}`,
  },
  {
    method: 'POST',
    path: '/login',
    status: 401,
    ms: 21,
    note: 'Scenario: wrong password',
    body: `{
  "error": "invalid_credentials",
  "message": "Email or password is wrong",
  "attemptsLeft": 2
}`,
  },
  {
    method: 'GET',
    path: '/payments',
    status: 503,
    ms: 2000,
    note: 'Scenario: slow and down',
    body: `{
  "error": "maintenance",
  "message": "Back in a few minutes",
  "retryAfter": 300
}`,
  },
];

/** JSON with its keys in the brand colour; each line eases in after the last. */
function Json({ text }: { text: string }) {
  return (
    <pre className="stagger text-muted-foreground overflow-x-auto font-mono text-[13px] leading-6">
      {text.split('\n').map((line, i) => {
        const m = /^(\s*)("[^"]+")(: )(.*)$/.exec(line);
        return (
          <span key={i} className="block">
            {m ? (
              <>
                {m[1]}
                <span className="text-primary">{m[2]}</span>
                {m[3]}
                <span className="text-foreground">{m[4]}</span>
              </>
            ) : (
              line
            )}
          </span>
        );
      })}
    </pre>
  );
}

/**
 * Mock calls and their answers. Steps through them by itself until the visitor
 * picks one; it waits while they point at it, and never moves for people who
 * asked for reduced motion.
 */
export function MockDemo({ compact = false }: { compact?: boolean }) {
  const calls = compact ? CALLS.slice(0, 3) : CALLS;
  const count = calls.length;
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (!auto || hovered) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setActive((i) => (i + 1) % count), 4000);
    return () => clearInterval(t);
  }, [auto, hovered, count]);

  const call = calls[active];

  return (
    <div
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className={cn(
        'bg-card/90 overflow-hidden rounded-2xl border text-left shadow-2xl backdrop-blur',
        !compact && 'md:grid md:grid-cols-[17rem_minmax(0,1fr)]'
      )}
    >
      <div
        role="group"
        aria-label="Example endpoints"
        className={cn(
          'bg-muted/40 no-scrollbar flex gap-1 overflow-x-auto border-b p-2',
          !compact && 'md:flex-col md:border-r md:border-b-0 md:p-3'
        )}
      >
        {calls.map((c, i) => (
          <button
            key={c.path}
            type="button"
            aria-pressed={i === active}
            onClick={() => {
              setActive(i);
              setAuto(false);
            }}
            className="aria-pressed:bg-background hover:bg-background/60 text-muted-foreground aria-pressed:text-foreground flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2 font-mono text-[13px] transition-colors aria-pressed:shadow-xs"
          >
            <MethodBadge method={c.method} />
            {c.path}
          </button>
        ))}
      </div>

      <div className="min-w-0 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1">
          <StatusCode code={call.status} className="text-sm" />
          <span className="text-muted-foreground font-mono text-xs tabular-nums">{call.ms} ms</span>
          <span
            key={active}
            className="text-muted-foreground animate-in fade-in text-xs duration-500 sm:ml-auto"
          >
            {call.note}
          </span>
        </div>
        <div className="min-h-36">
          <Json key={active} text={call.body} />
        </div>
      </div>
    </div>
  );
}
