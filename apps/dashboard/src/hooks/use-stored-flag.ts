'use client';

import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
// Also holds the answer when storage is blocked (private mode), until the page is reloaded.
const memory = new Set<string>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function read(key: string): boolean {
  if (memory.has(key)) return true;
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

/** Something this browser remembers once it has happened. True on the server, so it never flashes. */
export function useStoredFlag(key: string): [boolean, () => void] {
  const isSet = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => true
  );
  const set = useCallback(() => {
    memory.add(key);
    try {
      localStorage.setItem(key, '1');
    } catch {
      /* storage unavailable: `memory` has it */
    }
    listeners.forEach((l) => l());
  }, [key]);
  return [isSet, set];
}
