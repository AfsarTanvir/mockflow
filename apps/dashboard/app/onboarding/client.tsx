'use client';

import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCreateCompany } from '@/query/companies';
import { setActiveCompanyClient } from '@/lib/active-company';
import { createCompanySchema, type CreateCompanyInput } from '@/schema/companies';
import { Building2, MailOpen } from 'lucide-react';
import { useResendVerification } from '@/query/auth';
import { useAcceptInvite, usePendingInvites } from '@/query/teams';
import { useDeclineAfterAsking } from '@/hooks/use-decline-invite';
import { inviteTarget, joinedPath } from '@/lib/invite-target';
import { EntityIcon } from '@/components/layout/entity-icon';
import type { User } from '@/types';
import { AuthFrame } from '@/components/auth/auth-frame';
import { AuthHeading, authLinkClass } from '@/components/auth/auth-heading';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export default function OnboardingClient({ user }: { user: User }) {
  const router = useRouter();

  const { data: invites = [] } = usePendingInvites();
  const accept = useAcceptInvite();
  const { decline, isPending: declining } = useDeclineAfterAsking();
  const verification = useResendVerification();

  const { mutate: createCompany, isPending, error } = useCreateCompany();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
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

  function handleAccept(token: string) {
    accept.mutate(token, {
      onSuccess: (joined) => {
        if (joined.companySlug) setActiveCompanyClient(joined.companySlug);
        router.push(joinedPath(joined));
        router.refresh();
      },
    });
  }

  return (
    <AuthFrame>
      {invites.length > 0 && (
        <section className="mb-8 border-b pb-8">
          <AuthHeading icon={MailOpen} title="You're invited">
            Join what is already here, or set up your own company below.
          </AuthHeading>
          {accept.error && (
            <Alert variant="destructive" className="mb-4">
              {accept.error.message}
            </Alert>
          )}
          <ul className="space-y-3">
            {invites.map((invite) => {
              const { name } = inviteTarget(invite);
              return (
                <li key={invite.token} className="flex items-center gap-3">
                  <EntityIcon name={name} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground text-sm font-medium wrap-anywhere">{name}</p>
                    <p className="text-muted-foreground text-xs capitalize">{invite.kind}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={accept.isPending || declining}
                    aria-label={`Decline ${name}`}
                    onClick={() => decline(invite.token, invite)}
                  >
                    Decline
                  </Button>
                  <Button
                    size="sm"
                    disabled={accept.isPending || declining}
                    aria-label={`Join ${name}`}
                    onClick={() => handleAccept(invite.token)}
                  >
                    {accept.isPending && accept.variables === invite.token ? 'Joining…' : 'Join'}
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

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
        Joining a company that is already here? Ask its owner or an admin to invite{' '}
        <span className="text-foreground font-medium break-all">{user.email}</span>
        {user.emailVerified ? (
          ', then refresh this page.'
        ) : verification.isSuccess ? (
          '. We sent you a link: open it, then refresh this page to see your invites.'
        ) : (
          <>
            , and{' '}
            <button
              type="button"
              className={authLinkClass}
              disabled={verification.isPending}
              onClick={() => verification.mutate()}
            >
              verify that address
            </button>{' '}
            to see the invite here.
          </>
        )}
        {verification.error && (
          <span className="text-destructive mt-2 block">{verification.error.message}</span>
        )}
      </p>
    </AuthFrame>
  );
}
