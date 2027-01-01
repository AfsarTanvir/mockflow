'use client';

import { useState } from 'react';
import { Ban, Check, ChevronRight, CircleAlert, Loader2, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { AiToolCall } from '@/types/ai';

/** "create_endpoint" → "Create endpoint" */
function label(name: string) {
  const words = name.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function pretty(text: string) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function Json({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <p className="text-muted-foreground mb-1 text-[11px] font-medium">{title}</p>
      <pre
        tabIndex={0}
        className="bg-muted max-h-60 overflow-auto rounded-md p-2 font-mono text-[11px] break-words whitespace-pre-wrap"
      >
        {text}
      </pre>
    </div>
  );
}

const STATUS = {
  done: { icon: Check, className: 'text-success', text: 'Done' },
  error: { icon: CircleAlert, className: 'text-destructive', text: 'Failed' },
  rejected: { icon: Ban, className: 'text-muted-foreground', text: 'Not done' },
  running: { icon: Loader2, className: 'text-muted-foreground', text: 'Working' },
};

/** One finished or running call: a quiet line that opens to show what was sent and returned. */
export function ToolCallRow({ call, live }: { call: AiToolCall; live: boolean }) {
  const interrupted = call.status === 'running' && !live;
  const status = STATUS[interrupted ? 'error' : (call.status as keyof typeof STATUS)];
  return (
    <details className="group text-xs">
      <summary className="text-muted-foreground hover:text-foreground flex cursor-pointer list-none items-center gap-1.5 py-0.5 [&::-webkit-details-marker]:hidden">
        <status.icon
          aria-hidden
          className={cn(
            'size-3.5 shrink-0',
            status.className,
            call.status === 'running' && live && 'animate-spin motion-reduce:animate-none'
          )}
        />
        <span className="min-w-0 truncate">
          {label(call.name)}
          {call.target && <span className="text-foreground"> · {call.target}</span>}
        </span>
        <span className="sr-only">{interrupted ? 'Interrupted' : status.text}</span>
        <ChevronRight
          aria-hidden
          className="size-3 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none"
        />
      </summary>
      <div className="mt-1 mb-2 space-y-2 pl-5">
        <Json title="Sent" text={JSON.stringify(call.input, null, 2)} />
        {call.result && <Json title="Result" text={pretty(call.result)} />}
      </div>
    </details>
  );
}

/** The changes waiting for the user. Sent together once each one has an answer. */
export function ApprovalCard({
  calls,
  disabled,
  onDecide,
}: {
  calls: AiToolCall[];
  disabled: boolean;
  onDecide: (decisions: Record<string, boolean>) => void;
}) {
  const [decisions, setDecisions] = useState<Record<string, boolean>>({});

  function decide(ids: string[], approved: boolean) {
    const next = { ...decisions, ...Object.fromEntries(ids.map((id) => [id, approved])) };
    setDecisions(next);
    if (calls.every((c) => c.id in next)) onDecide(next);
  }
  const open = calls.filter((c) => !(c.id in decisions)).map((c) => c.id);

  return (
    <section
      aria-label="Waiting for your approval"
      className="border-warning/50 bg-card animate-in fade-in slide-in-from-bottom-2 space-y-3 rounded-xl border p-4 shadow-sm duration-300"
    >
      {calls.map((call) => {
        const destructive = call.access === 'destructive';
        const decision = decisions[call.id];
        return (
          <div key={call.id} className="space-y-2 not-last:border-b not-last:pb-3">
            <div className="flex items-start gap-2">
              <TriangleAlert
                aria-hidden
                className={cn(
                  'mt-0.5 size-4 shrink-0',
                  destructive ? 'text-destructive' : 'text-warning'
                )}
              />
              <p className="min-w-0 text-sm font-medium break-words">
                {label(call.name)}
                {call.target && <> · {call.target}</>}
              </p>
            </div>
            {call.warning && <p className="text-destructive text-xs">{call.warning}</p>}
            <Json title="Details" text={JSON.stringify(call.input, null, 2)} />
            {decision === undefined ? (
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => decide([call.id], false)}
                >
                  Decline
                </Button>
                <Button
                  size="sm"
                  variant={destructive ? 'destructive' : 'default'}
                  disabled={disabled}
                  onClick={() => decide([call.id], true)}
                >
                  Approve
                </Button>
              </div>
            ) : (
              <p className="text-muted-foreground text-right text-xs">
                {decision ? 'Approved' : 'Declined'}
              </p>
            )}
          </div>
        );
      })}
      {open.length > 1 && (
        <div className="flex items-center justify-end gap-2">
          <span className="text-muted-foreground mr-auto text-xs">{open.length} changes</span>
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => decide(open, false)}
          >
            Decline all
          </Button>
          <Button size="sm" disabled={disabled} onClick={() => decide(open, true)}>
            Approve all
          </Button>
        </div>
      )}
    </section>
  );
}
