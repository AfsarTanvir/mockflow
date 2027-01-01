'use client';

import { useState, type FormEvent } from 'react';
import { useMyCompanies } from '@/query/companies';
import {
  useCompanyInvites,
  useInviteToCompany,
  useProfilesInCompany,
  useRevokeCompanyInvite,
} from '@/query/profiles';
import { OpenInvites } from '@/components/dashboard/open-invites';
import { MemberGrid } from '@/components/dashboard/member-grid';
import { MemberManager } from '@/components/dashboard/member-manager';
import { CompanyPage } from '@/components/dashboard/company-page';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Select } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { rolesBelow, type AssignableRole } from '@/constants/roles';
import type { ProfileRole } from '@/types';

/** Owner/admin form: invite someone to the company by email. */
function InviteCard({ companyId, actorRole }: { companyId: string; actorRole: ProfileRole }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AssignableRole>('member');
  const [invited, setInvited] = useState<string | null>(null);
  const { mutate: invite, isPending, error, reset } = useInviteToCompany(companyId);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setInvited(null);
    invite(
      { email: email.trim(), role },
      {
        onSuccess: (sent) => {
          setInvited(sent.email);
          setEmail('');
          setRole('member');
        },
      }
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite someone</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-2">
              <Label htmlFor="memberEmail">Email</Label>
              <Input
                id="memberEmail"
                type="email"
                required
                maxLength={255}
                placeholder="teammate@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setInvited(null);
                  if (error) reset();
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="memberRole">Role</Label>
              <Select
                id="memberRole"
                value={role}
                onChange={(e) => setRole(e.target.value as AssignableRole)}
                className="w-full sm:w-32"
              >
                {rolesBelow(actorRole).map((r) => (
                  <option key={r} value={r}>
                    {r[0].toUpperCase() + r.slice(1)}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" disabled={isPending || email.trim().length === 0}>
              {isPending ? 'Inviting…' : 'Invite'}
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">
            They get a link by email and join when they accept it. You can also copy the link below.
          </p>
          {error && <Alert variant="destructive">{error.message}</Alert>}
          {invited && (
            <p role="status" className="text-success text-xs">
              {invited} was invited.
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

export default function CompanyMembersClient({ slug }: { slug: string }) {
  const { data: memberships = [] } = useMyCompanies();
  const membership = memberships.find((m) => m.company.slug === slug);
  const companyId = membership?.company.id ?? '';
  const actorRole = membership?.profile.role;
  const canManage = actorRole === 'owner' || actorRole === 'admin';
  const { data: invites = [] } = useCompanyInvites(companyId, canManage);
  const revoke = useRevokeCompanyInvite(companyId);
  const { data: profiles = [], isLoading, error } = useProfilesInCompany(companyId);

  // People who left or were removed keep their (inactive) profile row; they
  // aren't members any more, so don't list them.
  const members = profiles.filter((p) => p.status !== 'inactive');

  return (
    <CompanyPage slug={slug}>
      {canManage && companyId && actorRole && (
        <InviteCard companyId={companyId} actorRole={actorRole} />
      )}
      {revoke.error && <Alert variant="destructive">{revoke.error.message}</Alert>}
      {canManage && (
        <OpenInvites invites={invites} actorRole={actorRole} onRevoke={(id) => revoke.mutate(id)} />
      )}
      {isLoading || !membership ? (
        <ListSkeleton
          rows={6}
          className={canManage ? undefined : 'gap-3 sm:grid-cols-2 lg:grid-cols-3'}
        />
      ) : error && profiles.length === 0 ? (
        <Alert variant="destructive">{error.message}</Alert>
      ) : canManage ? (
        <MemberManager slug={slug} members={members} me={membership.profile} />
      ) : (
        <MemberGrid
          slug={slug}
          members={members.map((p) => ({
            profileId: p.id,
            displayName: p.displayName,
            avatarUrl: p.avatarUrl,
            role: p.role,
            subtitle: p.status === 'suspended' ? 'Suspended' : p.jobTitle,
          }))}
        />
      )}
    </CompanyPage>
  );
}
