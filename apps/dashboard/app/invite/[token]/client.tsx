'use client';

import { useRouter } from 'next/navigation';
import { useResendVerification } from '@/query/auth';
import { useAcceptInvite } from '@/query/teams';
import { AuthFrame } from '@/components/auth/auth-frame';
import { AuthHeading } from '@/components/auth/auth-heading';
import { EntityIcon } from '@/components/layout/entity-icon';
import { RoleBadge } from '@/components/layout/role-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { User } from '@/types';

type InviteInfo = {
  email: string;
  role: string;
  project: { id: string; name: string; slug: string };
};

export default function AcceptInviteClient({
  token,
  invite,
  sessionUser,
}: {
  token: string;
  invite: InviteInfo;
  sessionUser: User;
}) {
  const router = useRouter();
  const { mutate: acceptInvite, isPending, error } = useAcceptInvite();

  const verification = useResendVerification();

  const emailMismatch = sessionUser.email.toLowerCase() !== invite.email.toLowerCase();
  const needsVerifying = !emailMismatch && !sessionUser.emailVerified;

  function handleAccept() {
    acceptInvite(token, {
      onSuccess: ({ projectId }) => {
        router.push(`/dashboard/projects/${projectId}`);
      },
    });
  }

  return (
    <AuthFrame>
      <EntityIcon name={invite.project.name} className="mb-5 size-12 rounded-2xl text-sm" />
      <AuthHeading title={`Join ${invite.project.name}`}>
        You&apos;ve been invited to this project. <RoleBadge role={invite.role} className="ml-1" />
      </AuthHeading>

      {emailMismatch && (
        <Alert variant="warning" className="mb-5 block">
          This invite was sent to <strong>{invite.email}</strong>, but you&apos;re signed in as{' '}
          <strong>{sessionUser.email}</strong>. Sign in with the invited account to accept it.
        </Alert>
      )}
      {needsVerifying && (
        <Alert variant="warning" className="mb-5 block">
          {verification.isSuccess ? (
            <>
              We sent a link to <strong>{sessionUser.email}</strong>. Open it, then come back to
              this invite.
            </>
          ) : (
            <>
              Verify <strong>{sessionUser.email}</strong> first, so we know this invite is yours.
            </>
          )}
        </Alert>
      )}
      {(error ?? verification.error) && (
        <Alert variant="destructive" className="mb-5">
          {(error ?? verification.error)?.message}
        </Alert>
      )}

      <div className="flex gap-2">
        {needsVerifying ? (
          <Button
            size="lg"
            onClick={() => verification.mutate()}
            disabled={verification.isPending || verification.isSuccess}
          >
            {verification.isPending
              ? 'Sending…'
              : verification.isSuccess
                ? 'Link sent'
                : 'Send me a link'}
          </Button>
        ) : (
          <Button size="lg" onClick={handleAccept} disabled={isPending || emailMismatch}>
            {isPending ? 'Joining…' : 'Accept and open project'}
          </Button>
        )}
        <Button size="lg" variant="ghost" onClick={() => router.push('/dashboard')}>
          Not now
        </Button>
      </div>
    </AuthFrame>
  );
}
