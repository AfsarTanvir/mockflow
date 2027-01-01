import { requireUser } from '@/lib/require-user';
import EndpointsClient from './client';

export default async function EndpointsPage() {
  const user = await requireUser();
  return <EndpointsClient initialUser={user} />;
}
