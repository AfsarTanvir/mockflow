import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/require-user';
import { getMyCompanies } from '@/services/companies';
import { orNull } from '@/http-client/api-error';
import { getProject } from '@/services/projects';
// Reuse the full project-detail UI (endpoints, history, logs, settings).
// Access is enforced server-side by getProject → assertProjectAccess.
import ProjectDetailClient from '../../../../../../dashboard/projects/[id]/client';

/**
 * `?from=company`: opened from the company's project list. Company admins see every project there,
 * also those of private teams they can't open, so "back" has to lead to that list again.
 */
export default async function TeamProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; teamSlug: string; id: string }>;
  searchParams: Promise<{ from?: string; tab?: string }>;
}) {
  const [{ slug, teamSlug, id }, { from, tab }] = await Promise.all([params, searchParams]);

  const [user, project, companies] = await Promise.all([
    requireUser(),
    getProject(id).catch(orNull),
    from === 'company' ? getMyCompanies().catch(() => []) : [],
  ]);
  // The link may have been shared with someone who can't open the company's list.
  const role = companies.find((m) => m.company.slug === slug)?.profile.role;

  const back =
    role === 'owner' || role === 'admin'
      ? { href: `/companies/${slug}/projects`, label: 'Company projects' }
      : { href: `/companies/${slug}/teams/${teamSlug}/projects`, label: 'Team projects' };
  if (!project) redirect(back.href);

  return (
    <ProjectDetailClient initialUser={user} initialProject={project} initialTab={tab} back={back} />
  );
}
