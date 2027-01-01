import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/require-user';
import { AppShell } from '@/components/layout/app-shell';
import { getMyCompanies } from '@/services/companies';
import { getProjects } from '@/services/projects';

// Reads the auth cookie on every render → must not be statically prerendered.
// Cascades to all /dashboard/* routes.
export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  // No company yet: push them through onboarding, unless someone shared a project with them.
  // We tolerate a failed fetch (network blip) by letting them through; the
  // switcher in the header will simply show its loading state.
  try {
    const memberships = await getMyCompanies();
    if (memberships.length === 0 && (await getProjects()).length === 0) redirect('/onboarding');
  } catch (e) {
    // `redirect()` throws a NEXT_REDIRECT; rethrow so Next handles it. Anything
    // else (e.g. API timeout) is swallowed so the user isn't blocked.
    if (e instanceof Error && e.message.includes('NEXT_REDIRECT')) throw e;
  }

  return <AppShell user={user}>{children}</AppShell>;
}
