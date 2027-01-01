import { requireUser } from '@/lib/require-user';
import ProjectsClient from './client';

export default async function ProjectsPage() {
  const user = await requireUser();
  return <ProjectsClient initialUser={user} />;
}
