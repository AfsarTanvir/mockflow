import { redirect } from 'next/navigation';

import { getAuthUser } from '@/services/auth';
import { AppShell } from '@/components/layout/app-shell';
import type { User } from '@/types';

// Reads the auth cookie on every render → must not be statically prerendered.
// Cascades to all /admin/* routes.
export const dynamic = 'force-dynamic';

/**
 * Platform-admin (master agency) section. SSR-gated: only users flagged
 * `isSuperAdmin` by `/auth/me` may enter — everyone else is bounced back to
 * their dashboard. The API enforces the same rule on every `/api/admin/*` route.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  let user: User | null = null;
  try {
    user = await getAuthUser();
  } catch {
    redirect('/auth/login');
  }

  if (!user?.isSuperAdmin) redirect('/dashboard');

  return (
    <AppShell user={user} section="admin">
      {children}
    </AppShell>
  );
}
