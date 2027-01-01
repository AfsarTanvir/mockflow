import { requireUser } from '@/lib/require-user';
import DashboardClient from './client';

export default async function DashboardPage() {
  const user = await requireUser();
  return <DashboardClient initialUser={user} />;
}
