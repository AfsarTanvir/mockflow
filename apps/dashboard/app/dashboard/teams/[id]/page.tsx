import { redirect } from 'next/navigation';
import { orNull } from '@/http-client/api-error';
import { getMyCompanies } from '@/services/companies';
import { getWorkspaceTeam } from '@/services/teams';

/** Teams live in their company; this keeps old links working. */
export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [team, memberships] = await Promise.all([
    getWorkspaceTeam(id).catch(orNull),
    getMyCompanies(),
  ]);
  const company = memberships.find((m) => m.company.id === team?.companyId)?.company;
  redirect(team && company ? `/companies/${company.slug}/teams/${team.slug}` : '/dashboard/teams');
}
