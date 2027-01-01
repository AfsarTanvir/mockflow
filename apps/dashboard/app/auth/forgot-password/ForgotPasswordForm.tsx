'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MailCheck } from 'lucide-react';
import { useForgotPassword } from '@/query/auth';
import { AuthHeading, authLinkClass } from '@/components/auth/auth-heading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { Alert } from '@/components/ui/alert';

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const { mutate: forgot, isPending, isSuccess, error } = useForgotPassword();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setSubmittedEmail(trimmed);
    forgot(trimmed);
  }

  if (isSuccess) {
    return (
      <div>
        <AuthHeading icon={MailCheck} title="Check your email">
          We&apos;ve sent a reset link to{' '}
          <span className="text-foreground font-medium break-all">{submittedEmail}</span>. It
          expires in 1 hour.
        </AuthHeading>
        <p className="text-muted-foreground text-sm">
          Don&apos;t see it? Check your spam folder, or{' '}
          <Link href="/auth/login" className={authLinkClass}>
            go back to sign in
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading title="Reset your password">
        Enter the email you signed up with. We&apos;ll send you a link to set a new password.
      </AuthHeading>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Email" htmlFor="email">
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </Field>

        {error && (
          <Alert variant="destructive" className="flex-col">
            <p>
              {(error as any)?.response?.data?.message ??
                "We couldn't send the reset link. Try again in a moment."}
            </p>
            {(error as any)?.response?.status === 404 && (
              <p>
                <Link href="/auth/register" className="font-medium underline">
                  Create an account
                </Link>{' '}
                instead.
              </p>
            )}
          </Alert>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={isPending || !email.trim()}>
          {isPending ? 'Sending…' : 'Send reset link'}
        </Button>
      </form>

      <p className="text-muted-foreground mt-8 text-sm">
        Remembered your password?{' '}
        <Link href="/auth/login" className={authLinkClass}>
          Sign in
        </Link>
      </p>
    </div>
  );
}
