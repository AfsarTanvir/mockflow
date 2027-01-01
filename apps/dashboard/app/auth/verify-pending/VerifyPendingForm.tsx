'use client';

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CircleCheck, Mail } from 'lucide-react';
import { useResendVerification } from '@/query/auth';
import { AuthHeading, authLinkClass } from '@/components/auth/auth-heading';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';

export default function VerifyPendingForm() {
  const searchParams = useSearchParams();
  const email = searchParams.get('email') ?? 'your email';

  const { mutate: resend, isPending, isSuccess, error } = useResendVerification();

  return (
    <div>
      <AuthHeading icon={Mail} title="Check your email">
        We sent a verification link to{' '}
        <span className="text-foreground font-medium break-all">{email}</span>. It expires in 10
        minutes.
      </AuthHeading>

      {error && (
        <Alert variant="destructive" className="mb-4">
          {(error as any)?.response?.data?.message ?? "We couldn't send it again. Try once more."}
        </Alert>
      )}
      {isSuccess ? (
        <Alert variant="success">
          <CircleCheck /> Sent again. Check your inbox.
        </Alert>
      ) : (
        <Button variant="outline" size="lg" onClick={() => resend()} disabled={isPending}>
          {isPending ? 'Sending…' : 'Send it again'}
        </Button>
      )}

      <p className="mt-8 text-sm">
        <Link href="/auth/login" className={authLinkClass}>
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
