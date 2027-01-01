'use client';

import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useSignIn } from '@/query/auth';
import { loginSchema, type LoginInput } from '@/schema/auth';
import { AuthHeading, authLinkClass } from '@/components/auth/auth-heading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import { safeNext } from '@/lib/login-path';
import { Alert } from '@/components/ui/alert';

export default function LoginForm() {
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get('next'));

  const { mutate: signIn, isPending, error } = useSignIn(next);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  return (
    <div>
      <AuthHeading title="Sign in">Welcome back to MockFlow.</AuthHeading>

      {error && (
        <Alert variant="destructive" className="mb-4">
          {error.message}
        </Alert>
      )}

      <form onSubmit={handleSubmit((data) => signIn(data))} noValidate className="space-y-4">
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input
            autoComplete="email"
            id="email"
            type="email"
            placeholder="you@example.com"
            aria-invalid={!!errors.email}
            {...register('email')}
          />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          aside={
            <Link href="/auth/forgot-password" className={`text-xs ${authLinkClass}`}>
              Forgot password?
            </Link>
          }
        >
          <PasswordInput
            id="password"
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            {...register('password')}
          />
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={isPending}>
          {isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <p className="text-muted-foreground mt-8 text-sm">
        Don&apos;t have an account?{' '}
        <Link
          href={`/auth/register${next !== '/dashboard' ? `?next=${encodeURIComponent(next)}` : ''}`}
          className={authLinkClass}
        >
          Sign up
        </Link>
      </p>
    </div>
  );
}
