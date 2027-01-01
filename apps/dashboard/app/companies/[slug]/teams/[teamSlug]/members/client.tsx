'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Trash2, UserPlus, UsersRound } from 'lucide-react';
import { useProfilesInCompany } from '@/query/profiles';
import {
  useAddTeamMember,
  useChangeTeamMemberRole,
  useRemoveTeamMember,
} from '@/query/team-memberships';
import { useConfirm } from '@/providers/ConfirmProvider';
import type { TeamMembership, WorkspaceTeamRole } from '@/types';
import { TeamPage, type TeamView } from '@/components/dashboard/team-page';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Section } from '@/components/layout/page';
import { PersonAvatar } from '@/components/layout/person-avatar';
import { RoleBadge } from '@/components/layout/role-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';

export default function TeamMembersClient({ slug, teamSlug }: { slug: string; teamSlug: string }) {
  return (
    <TeamPage slug={slug} teamSlug={teamSlug}>
      {(view) => <Members slug={slug} view={view} />}
    </TeamPage>
  );
}

function Members({ slug, view }: { slug: string; view: TeamView }) {
  const { team, canManage, myProfileId } = view;
  const { data: members, error } = view.members;

  if (!members) {
    return error ? <Alert variant="destructive">{error.message}</Alert> : <ListSkeleton rows={4} />;
  }

  return (
    <>
      {canManage && (
        <Card className="p-5">
          <h2 className="text-foreground mb-4 text-sm font-semibold">Add someone</h2>
          <AddMemberForm
            teamId={team.id}
            companyId={team.companyId}
            existingMemberProfileIds={members.map((m) => m.profileId)}
          />
        </Card>
      )}

      <Section title={`Members (${members.length})`}>
        {members.length === 0 ? (
          <EmptyState
            icon={UsersRound}
            title="No members yet"
            description={canManage ? 'Add the first person above.' : undefined}
          />
        ) : (
          <Card className="overflow-hidden">
            <ul className="stagger divide-y">
              {members.map((m) => (
                <MemberRow
                  key={m.id}
                  membership={m}
                  slug={slug}
                  teamId={team.id}
                  companyId={team.companyId}
                  canManage={canManage}
                  isSelf={m.profileId === myProfileId}
                />
              ))}
            </ul>
          </Card>
        )}
      </Section>
    </>
  );
}

function AddMemberForm({
  teamId,
  companyId,
  existingMemberProfileIds,
}: {
  teamId: string;
  companyId: string;
  existingMemberProfileIds: string[];
}) {
  const { mutate: addMember, isPending, error } = useAddTeamMember(teamId, companyId);
  const { data: companyProfiles, error: profilesError } = useProfilesInCompany(companyId);
  const [profileId, setProfileId] = useState('');
  const [role, setRole] = useState<WorkspaceTeamRole>('member');

  const eligible = companyProfiles?.filter(
    (p) => p.status === 'active' && !existingMemberProfileIds.includes(p.id)
  );

  function handle(e: React.FormEvent) {
    e.preventDefault();
    if (!profileId) return;
    addMember(
      { profileId, role },
      {
        onSuccess: () => {
          setProfileId('');
          setRole('member');
        },
      }
    );
  }

  if (!eligible) {
    return profilesError ? (
      <Alert variant="destructive">{profilesError.message}</Alert>
    ) : (
      <ListSkeleton rows={1} rowClassName="h-9 rounded-lg" />
    );
  }

  if (eligible.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Everyone active in the company is already on this team.
      </p>
    );
  }

  return (
    <form onSubmit={handle} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Select
          aria-label="Person"
          value={profileId}
          onChange={(e) => setProfileId(e.target.value)}
          className="sm:flex-1"
        >
          <option value="">Choose a person…</option>
          {eligible.map((p) => (
            <option key={p.id} value={p.id}>
              {p.displayName}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value as WorkspaceTeamRole)}
          className="sm:w-32"
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </Select>
        <Button type="submit" disabled={!profileId || isPending}>
          <UserPlus /> Add
        </Button>
      </div>
      {error && <Alert variant="destructive">{error.message}</Alert>}
    </form>
  );
}

function MemberRow({
  membership,
  slug,
  teamId,
  companyId,
  canManage,
  isSelf,
}: {
  membership: TeamMembership;
  slug: string;
  teamId: string;
  companyId: string;
  canManage: boolean;
  isSelf: boolean;
}) {
  const name = membership.profile?.displayName ?? 'Unknown profile';
  const change = useChangeTeamMemberRole(teamId, companyId);
  const remove = useRemoveTeamMember(teamId, companyId);
  const error = change.error ?? remove.error;
  const confirm = useConfirm();
  const router = useRouter();

  return (
    <li className="row-hover flex flex-wrap items-center gap-3 px-4 py-3">
      <PersonAvatar name={name} src={membership.profile?.avatarUrl} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-foreground truncate text-sm font-medium">
          {membership.profile ? (
            <Link
              href={`/companies/${slug}/members/${membership.profileId}`}
              className="hover:text-primary transition-colors hover:underline"
            >
              {name}
            </Link>
          ) : (
            name
          )}
          {isSelf && <span className="text-muted-foreground ml-1.5 text-xs">(you)</span>}
        </p>
        <p className="text-muted-foreground text-xs">
          <span className="capitalize">{membership.profile?.companyRole}</span> of the company
          {membership.profile && membership.profile.status !== 'active' && (
            <span className="text-destructive ml-1">· {membership.profile.status}</span>
          )}
        </p>
      </div>
      <RoleBadge role={membership.role} />

      {isSelf && (
        <Button
          variant="ghost"
          size="sm"
          disabled={remove.isPending}
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          onClick={async () => {
            const ok = await confirm({
              title: 'Leave this team?',
              description: 'You lose access to its projects. A team admin can add you again.',
              confirmText: 'Leave',
              destructive: true,
            });
            if (!ok) return;
            remove.mutate(membership.profileId, {
              onSuccess: () => router.push(`/companies/${slug}/teams`),
            });
          }}
        >
          Leave
        </Button>
      )}
      {canManage && !isSelf && (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Make ${name} ${membership.role === 'member' ? 'an admin' : 'a member'}`}
            disabled={change.isPending}
            onClick={() => {
              remove.reset();
              change.mutate({
                profileId: membership.profileId,
                role: membership.role === 'member' ? 'admin' : 'member',
              });
            }}
          >
            {membership.role === 'member' ? 'Make admin' : 'Make member'}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${name}`}
            title="Remove from team"
            disabled={remove.isPending}
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={async () => {
              const ok = await confirm({
                title: 'Remove member?',
                description: `${name} loses access to this team's projects.`,
                confirmText: 'Remove',
                destructive: true,
              });
              if (!ok) return;
              change.reset();
              remove.mutate(membership.profileId);
            }}
          >
            <Trash2 />
          </Button>
        </div>
      )}
      {error && (
        <Alert variant="destructive" className="basis-full">
          {error.message}
        </Alert>
      )}
    </li>
  );
}
