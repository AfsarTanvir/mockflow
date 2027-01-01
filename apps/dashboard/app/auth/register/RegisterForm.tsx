'use client';

import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useSignUp } from '@/query/auth';
import { registerSchema, type RegisterInput } from '@/schema/auth';
import { AuthHeading, authLinkClass } from '@/components/auth/auth-heading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import { safeNext } from '@/lib/login-path';
import { Alert } from '@/components/ui/alert';

export default function RegisterForm() {
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get('next'));

  const { mutate: signUp, isPending, error } = useSignUp(next);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  function onSubmit({ confirmPassword: _, ...data }: RegisterInput) {
    signUp(data);
  }

  return (
    <div>
      <AuthHeading title="Create account">Free, and ready to use in a minute.</AuthHeading>

      {error && (
        <Alert variant="destructive" className="mb-4">
          {error.message}
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Field label="Name" htmlFor="name" error={errors.name?.message}>
          <Input
            autoComplete="name"
            id="name"
            type="text"
            placeholder="Maya Rahman"
            aria-invalid={!!errors.name}
            {...register('name')}
          />
        </Field>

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
          hint="At least 8 characters"
          error={errors.password?.message}
        >
          <PasswordInput
            autoComplete="new-password"
            id="password"

            aria-invalid={!!errors.password}
            {...register('password')}
          />
        </Field>

        <Field
          label="Confirm password"
          htmlFor="confirmPassword"
          error={errors.confirmPassword?.message}
        >
          <PasswordInput
            autoComplete="new-password"
            id="confirmPassword"

            aria-invalid={!!errors.confirmPassword}
            {...register('confirmPassword')}
          />
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={isPending}>
          {isPending ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className="text-muted-foreground mt-8 text-sm">
        Already have an account?{' '}
        <Link
          href={`/auth/login${next !== '/dashboard' ? `?next=${encodeURIComponent(next)}` : ''}`}
          className={authLinkClass}
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
