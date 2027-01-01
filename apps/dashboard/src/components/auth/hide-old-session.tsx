'use client';

import { useEffect } from 'react';
import { getImpersonatedName } from '@/lib/impersonation';

/**
 * Sign-ins from before January 2027 are in a cookie that scripts can read, with a copy in
 * localStorage. Keeps the person signed in and hides the token. Those cookies last a week,
 * so this can go a week after everyone has the new version.
 */
export function HideOldSession() {
  useEffect(() => {
    try {
      localStorage.removeItem('token');
    } catch {
      // Blocked storage: nothing was kept there either.
    }
    const token = document.cookie.match(/(?:^|;\s*)token=([^;]+)/)?.[1];
    if (!token || getImpersonatedName()) return;
    void fetch('/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    }).catch(() => {});
  }, []);
  return null;
}
