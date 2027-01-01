'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CircleCheck, Unlink } from 'lucide-react';
import { useResetPassword } from '@/query/auth';
import { AuthHeading, authLinkClass } from '@/components/auth/auth-heading';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import { Alert } from '@/components/ui/alert';

export default function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') ?? '';

  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const { mutate: reset, isPending, isSuccess, error } = useResetPassword();

  const pwError = newPassword && newPassword.length < 8 ? 'Minimum 8 characters' : null;
  const confirmError = confirm && newPassword !== confirm ? 'Passwords do not match' : null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newPassword || pwError || confirmError) return;
    reset({ token, newPassword });
  }

  useEffect(() => {
    if (isSuccess) {
      const timer = setTimeout(() => router.push('/auth/login'), 2000);
      return () => clearTimeout(timer);
    }
  }, [isSuccess, router]);

  if (!token) {
    return (
      <div>
        <AuthHeading icon={Unlink} tone="destructive" title="This link is incomplete">
          Open the link from your email again, or ask for a new one.
        </AuthHeading>
        <Link href="/auth/forgot-password" className={`text-sm ${authLinkClass}`}>
          Request a new reset link
        </Link>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <AuthHeading icon={CircleCheck} tone="success" title="Password updated">
        Taking you to sign in…
      </AuthHeading>
    );
  }

  return (
    <div>
      <AuthHeading title="Choose a new password">
        You&apos;ll use it the next time you sign in.
      </AuthHeading>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Field
          label="New password"
          htmlFor="newPassword"
          hint="At least 8 characters"
          error={pwError ?? undefined}
        >
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            aria-invalid={!!pwError}
            required
          />
        </Field>

        <Field label="Confirm new password" htmlFor="confirm" error={confirmError ?? undefined}>
          <PasswordInput
            id="confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={!!confirmError}
            required
          />
        </Field>

        {error && (
          <Alert variant="destructive">
            {(error as any)?.response?.data?.message ??
              "We couldn't update your password. Try again."}
          </Alert>
        )}

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={isPending || !newPassword || !!pwError || newPassword !== confirm}
        >
          {isPending ? 'Saving…' : 'Save new password'}
        </Button>
      </form>
    </div>
  );
}
