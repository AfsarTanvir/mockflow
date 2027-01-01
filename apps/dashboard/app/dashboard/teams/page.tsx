import { redirect } from 'next/navigation';
import { getActiveCompanyServer } from '@/lib/active-company';
import { getMyCompanies } from '@/services/companies';

/** Teams live in their company; this keeps old links working. */
export default async function TeamsPage() {
  const [active, memberships] = await Promise.all([getActiveCompanyServer(), getMyCompanies()]);
  const slugs = memberships.map((m) => m.company.slug);
  const slug = active && slugs.includes(active) ? active : slugs[0];
  redirect(slug ? `/companies/${slug}/teams` : '/onboarding');
}
