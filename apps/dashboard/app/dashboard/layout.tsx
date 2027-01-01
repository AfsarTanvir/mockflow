import { redirect } from 'next/navigation';
import { getAuthUser } from '@/services/auth';
import { AppShell } from '@/components/layout/app-shell';
import { getMyCompanies } from '@/services/companies';

// Reads the auth cookie on every render → must not be statically prerendered.
// Cascades to all /dashboard/* routes.
export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  let user = null;

  try {
    user = await getAuthUser();
  } catch {
    redirect('/auth/login');
  }

  // If the user has no active company memberships, push them through onboarding.
  // We tolerate a failed fetch (network blip) by letting them through; the
  // switcher in the header will simply show its loading state.
  try {
    const memberships = await getMyCompanies();
    if (memberships.length === 0) redirect('/onboarding');
  } catch (e) {
    // `redirect()` throws a NEXT_REDIRECT; rethrow so Next handles it. Anything
    // else (e.g. API timeout) is swallowed so the user isn't blocked.
    if (e instanceof Error && e.message.includes('NEXT_REDIRECT')) throw e;
  }

  return <AppShell user={user}>{children}</AppShell>;
}
