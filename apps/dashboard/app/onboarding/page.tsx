import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/require-user';
import { getMyCompanies } from '@/services/companies';
import OnboardingClient from './client';

// Reads the auth cookie on every render → must not be statically prerendered.
export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  const { email } = await requireUser();

  // If the user already has at least one active membership, send them to the
  // dashboard. Onboarding is only for the zero-companies case.
  let memberships: Awaited<ReturnType<typeof getMyCompanies>> = [];
  try {
    memberships = await getMyCompanies();
  } catch {
    memberships = [];
  }
  if (memberships.length > 0) redirect('/dashboard');

  return <OnboardingClient email={email} />;
}
