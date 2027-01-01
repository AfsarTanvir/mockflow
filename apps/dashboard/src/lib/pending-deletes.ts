import { useCallback, useSyncExternalStore } from 'react';
import httpClient from '@/http-client';
import { toasts } from '@/lib/notify';

/**
 * Deleting with an Undo. What is deleted disappears at once, and the request goes out a few seconds
 * later, so an undo brings back everything that hangs on it: scenarios, calls, schedules.
 */
const UNDO_MS = 6000;

interface Pending {
  /** Where the DELETE goes, for when the page closes first. */
  path: string;
  send: () => Promise<unknown>;
  timer: ReturnType<typeof setTimeout>;
  toast: string;
}

/** These can still be undone. */
const waiting = new Map<string, Pending>();

const NONE: ReadonlySet<string> = new Set();
/** What lists leave out: everything waiting, or on its way to the server. */
let hidden = NONE;
const listeners = new Set<() => void>();

function setHidden(change: (ids: Set<string>) => void) {
  const next = new Set(hidden);
  change(next);
  hidden = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** No longer to be undone. */
function take(id: string): Pending | undefined {
  const pending = waiting.get(id);
  if (!pending) return undefined;
  waiting.delete(id);
  clearTimeout(pending.timer);
  toasts.close(pending.toast);
  return pending;
}

async function send(id: string) {
  // The mutation itself says what went wrong; then the item is back in its list.
  await take(id)
    ?.send()
    .catch(() => {});
  setHidden((ids) => ids.delete(id));
}

/** A closing page can't wait: `keepalive` lets the requests outlive it. */
function sendAllNow() {
  for (const id of [...waiting.keys()]) {
    const { path } = take(id)!;
    void fetch(path, { method: 'DELETE', keepalive: true }).catch(() => {});
  }
}

export function deleteWithUndo(item: {
  id: string;
  path: string;
  /** Says what is gone: "Deleted GET /users". */
  message: string;
  send: () => Promise<unknown>;
}) {
  const { id, path, message } = item;
  if (hidden.has(id)) return;
  window.addEventListener('pagehide', sendAllNow); // adding it again changes nothing
  waiting.set(id, {
    path,
    send: item.send,
    timer: setTimeout(() => void send(id), UNDO_MS),
    toast: toasts.add({
      title: message,
      type: 'success',
      timeout: 0, // it goes when the time to undo is over
      actionProps: {
        children: 'Undo',
        onClick: () => {
          if (take(id)) setHidden((ids) => ids.delete(id));
        },
      },
    }),
  });
  setHidden((ids) => ids.add(id));
}

/** Sends what is waiting, oldest first. */
export async function settleDeletes() {
  for (const id of [...waiting.keys()]) await send(id);
}

// Any other change may count on the delete: a new endpoint on the same path, or signing out.
if (typeof window !== 'undefined') {
  httpClient.interceptors.request.use(async (config) => {
    const deletes = hidden.has(config.url?.split('/').pop() ?? '');
    if (config.method !== 'get' && !deletes) await settleDeletes();
    return config;
  });
}

/** For a query's `select`: its list without what was just deleted. */
export function useWithoutDeleted<T extends { id: string }>() {
  const ids = useSyncExternalStore(
    subscribe,
    () => hidden,
    () => NONE
  );
  return useCallback(
    (list: T[]) =>
      list.some((item) => ids.has(item.id)) ? list.filter((i) => !ids.has(i.id)) : list,
    [ids]
  );
}
