'use client';

import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCreateCompany } from '@/query/companies';
import { setActiveCompanyClient } from '@/lib/active-company';
import { createCompanySchema, type CreateCompanyInput } from '@/schema/companies';
import { Building2 } from 'lucide-react';
import { AuthFrame } from '@/components/auth/auth-frame';
import { AuthHeading } from '@/components/auth/auth-heading';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export default function OnboardingClient({ email }: { email: string }) {
  const router = useRouter();

  const { mutate: createCompany, isPending, error } = useCreateCompany();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateCompanyInput>({
    resolver: zodResolver(createCompanySchema),
    defaultValues: { name: '', visibility: 'private' },
  });

  function handleCreate(data: CreateCompanyInput) {
    createCompany(data, {
      onSuccess: (res) => {
        setActiveCompanyClient(res.company.slug);
        router.push('/dashboard');
        router.refresh();
      },
    });
  }

  return (
    <AuthFrame>
      <AuthHeading icon={Building2} title="Set up your company">
        Your projects and teams live in it. You&apos;ll be its owner, and you can change all of this
        later.
      </AuthHeading>

      <form onSubmit={handleSubmit(handleCreate)} className="space-y-4" noValidate>
        {error && <Alert variant="destructive">{error.message}</Alert>}

        <Field label="Company name" htmlFor="name" error={errors.name?.message}>
          <Input
            id="name"
            autoComplete="organization"
            placeholder="Acme Inc."
            aria-invalid={!!errors.name}
            {...register('name')}
          />
        </Field>

        <Field label="Who can find it" htmlFor="visibility">
          <Select id="visibility" className="w-full" {...register('visibility')}>
            <option value="private">Private: only its members</option>
            <option value="protected">Protected: listed, join by approval</option>
            <option value="public">Public: anyone can join</option>
          </Select>
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={isPending}>
          {isPending ? 'Creating…' : 'Create company'}
        </Button>
      </form>

      <p className="text-muted-foreground mt-8 border-t pt-5 text-sm">
        Joining a company that is already here? Ask its owner or an admin to add{' '}
        <span className="text-foreground font-medium break-all">{email}</span>, then refresh this
        page.
      </p>
    </AuthFrame>
  );
}
