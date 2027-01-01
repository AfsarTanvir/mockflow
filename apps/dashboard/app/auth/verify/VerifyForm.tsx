'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CircleCheck, CircleX, Loader2 } from 'lucide-react';
import { useVerifyEmail } from '@/query/auth';
import { AuthHeading, authLinkClass } from '@/components/auth/auth-heading';

export default function VerifyForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') ?? '';

  const { mutate: verify, isSuccess, isError, error } = useVerifyEmail();

  useEffect(() => {
    if (token) verify(token);
  }, [token, verify]);

  useEffect(() => {
    if (isSuccess) {
      const timer = setTimeout(() => router.push('/auth/login'), 2500);
      return () => clearTimeout(timer);
    }
  }, [isSuccess, router]);

  if (!token || isError) {
    return (
      <div>
        <AuthHeading icon={CircleX} tone="destructive" title="This link doesn't work">
          {token
            ? ((error as any)?.response?.data?.message ??
              'It may have expired, or been used already.')
            : 'Part of it is missing. Open the link from your email again.'}
        </AuthHeading>
        <Link href="/auth/login" className={`text-sm ${authLinkClass}`}>
          Back to sign in
        </Link>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <AuthHeading icon={CircleCheck} tone="success" title="Email verified">
        Taking you to sign in…
      </AuthHeading>
    );
  }

  return (
    <AuthHeading icon={Loader2} spin title="Verifying your email">
      This takes a moment.
    </AuthHeading>
  );
}
