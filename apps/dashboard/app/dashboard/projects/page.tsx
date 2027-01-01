import { getAuthUser } from '@/services/auth';
import ProjectsClient from './client';

/** `?new=1` opens the form for a new project right away. */
export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const [user, query] = await Promise.all([getAuthUser(), searchParams]);
  return <ProjectsClient initialUser={user} startCreating={!!query.new} />;
}
