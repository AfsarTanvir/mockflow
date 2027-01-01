import { requireUser } from '@/lib/require-user';
import AccountClient from './client';

export default async function AccountPage() {
  const user = await requireUser();
  return <AccountClient initialUser={user} />;
}
