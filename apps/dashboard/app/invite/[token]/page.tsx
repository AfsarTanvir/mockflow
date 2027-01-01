import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CloudOff, Unlink } from 'lucide-react';
import { AuthFrame } from '@/components/auth/auth-frame';
import { AuthHeading, authLinkClass } from '@/components/auth/auth-heading';
import AcceptInviteClient from './client';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333';

type InviteInfo = {
  email: string;
  role: string;
  project: { id: string; name: string; slug: string };
};

/** 'gone': there is no such open invite. 'failed': we couldn't find out. */
async function getInviteInfo(token: string): Promise<InviteInfo | 'gone' | 'failed'> {
  try {
    const res = await fetch(`${API_URL}/api/invites/${token}`, { cache: 'no-store' });
    if (res.status === 404 || res.status === 410) return 'gone';
    if (!res.ok) return 'failed';
    return await res.json();
  } catch {
    return 'failed';
  }
}

async function getSessionUser(): Promise<{ id: string; email: string; name: string } | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) return null;
    const res = await fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, sessionUser] = await Promise.all([getInviteInfo(token), getSessionUser()]);

  if (invite === 'failed') {
    return (
      <AuthFrame>
        <AuthHeading icon={CloudOff} tone="destructive" title="We couldn't open this invite">
          Something went wrong on our side. The invite may still be fine, so try again in a moment.
        </AuthHeading>
        {/* A plain link, so the page is loaded again. */}
        <a href={`/invite/${token}`} className={`text-sm ${authLinkClass}`}>
          Try again
        </a>
      </AuthFrame>
    );
  }

  if (invite === 'gone') {
    return (
      <AuthFrame>
        <AuthHeading icon={Unlink} tone="destructive" title="This invite is no longer valid">
          It may have expired, or been used or withdrawn. Ask the person who sent it for a new one.
        </AuthHeading>
        <Link href="/dashboard" className={`text-sm ${authLinkClass}`}>
          Go to your dashboard
        </Link>
      </AuthFrame>
    );
  }

  if (!sessionUser) {
    redirect(`/auth/login?next=/invite/${token}`);
  }

  return <AcceptInviteClient token={token} invite={invite} sessionUser={sessionUser} />;
}
