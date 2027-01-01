import { redirect } from 'next/navigation';
import { getAuthUser } from '@/services/auth';
import { getProject } from '@/services/projects';
import ProjectDetailClient from './client';

/** `?tab=logs` opens that tab. */
export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);

  const [user, project] = await Promise.all([getAuthUser(), getProject(id).catch(() => null)]);

  if (!project) redirect('/dashboard/projects');

  return <ProjectDetailClient initialUser={user} initialProject={project} initialTab={tab} />;
}
