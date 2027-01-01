import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/require-user';
import { AppShell } from '@/components/layout/app-shell';
import { getMyCompanies } from '@/services/companies';

/**
 * Company workspace shell (/companies/:slug/…). Auth-gated, and gated on
 * membership of this specific company (non-members are bounced to /dashboard).
 * Reuses the same app shell as the personal area for consistent chrome.
 */
export default async function CompanyLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const user = await requireUser();

  try {
    const memberships = await getMyCompanies();
    if (!memberships.some((m) => m.company.slug === slug)) redirect('/dashboard');
  } catch (e) {
    // rethrow redirect; tolerate a transient fetch failure (page re-checks)
    if (e instanceof Error && e.message.includes('NEXT_REDIRECT')) throw e;
  }

  return <AppShell user={user}>{children}</AppShell>;
}
