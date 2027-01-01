'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, UserPlus, UsersRound } from 'lucide-react';
import { useWorkspaceTeam, useDeleteWorkspaceTeam } from '@/query/teams';
import { useMyProfile } from '@/query/profiles';
import { useProfilesInCompany } from '@/query/profiles';
import {
  useTeamMembers,
  useAddTeamMember,
  useChangeTeamMemberRole,
  useRemoveTeamMember,
} from '@/query/team-memberships';
import { useConfirm } from '@/providers/ConfirmProvider';
import type { WorkspaceTeamRole } from '@/types';
import { VisibilityBadge } from '@/components/dashboard/team-card';
import { EntityIcon } from '@/components/layout/entity-icon';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Page, PageHeader, Section } from '@/components/layout/page';
import { PersonAvatar } from '@/components/layout/person-avatar';
import { RoleBadge } from '@/components/layout/role-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

export default function TeamDetailClient({ teamId }: { teamId: string }) {
  const router = useRouter();
  const { data: team, isLoading: teamLoading, isError: teamError } = useWorkspaceTeam(teamId);
  const companyId = team?.companyId ?? '';

  const { data: myProfile } = useMyProfile(companyId);
  const {
    data: members = [],
    isLoading: membersLoading,
    error: membersError,
  } = useTeamMembers(teamId);
  const { data: companyProfiles = [] } = useProfilesInCompany(companyId);

  const myMembership = members.find((m) => m.profileId === myProfile?.id);
  const isCompanyAdmin = myProfile?.role === 'owner' || myProfile?.role === 'admin';
  const isTeamAdmin = myMembership?.role === 'admin';
  const canManage = isCompanyAdmin || isTeamAdmin;

  const {
    mutate: deleteTeam,
    isPending: deleting,
    error: deleteError,
  } = useDeleteWorkspaceTeam(companyId);
  const confirm = useConfirm();

  async function handleDelete() {
    const ok = await confirm({
      title: 'Delete team?',
      description: `"${team?.name}" and every project in it will be permanently deleted. This cannot be undone.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    deleteTeam(teamId, {
      onSuccess: () => router.push('/dashboard/teams'),
    });
  }

  const back = { href: '/dashboard/teams', label: 'Teams' };

  if (teamError) {
    return (
      <Page>
        <PageHeader back={back} title="Team" />
        <EmptyState
          icon={UsersRound}
          title="You can't open this team"
          description="It doesn't exist, or you're not a member of it."
        />
      </Page>
    );
  }

  if (teamLoading || !team) {
    return (
      <Page>
        <PageHeader back={back} title={<Skeleton className="h-7 w-48" />} />
        <ListSkeleton rows={4} />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        back={back}
        media={
          <EntityIcon name={team.name} color={team.color} className="size-12 rounded-2xl text-sm" />
        }
        title={team.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <VisibilityBadge visibility={team.visibility} />
            {team.description}
          </span>
        }
        actions={
          canManage && (
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              <Trash2 /> {deleting ? 'Deleting…' : 'Delete team'}
            </Button>
          )
        }
      />

      {deleteError && <Alert variant="destructive">{deleteError.message}</Alert>}

      {canManage && (
        <Card className="p-5">
          <h2 className="text-foreground mb-4 text-sm font-semibold">Add someone</h2>
          <AddMemberForm
            teamId={teamId}
            companyId={companyId}
            existingMemberProfileIds={members.map((m) => m.profileId)}
            companyProfiles={companyProfiles}
          />
        </Card>
      )}

      <Section title={`Members (${members.length})`}>
        {membersLoading ? (
          <ListSkeleton rows={3} />
        ) : membersError && members.length === 0 ? (
          <Alert variant="destructive">{membersError.message}</Alert>
        ) : members.length === 0 ? (
          <EmptyState icon={UsersRound} title="No members yet" />
        ) : (
          <Card>
            <ul className="stagger divide-y">
              {members.map((m) => (
                <MemberRow
                  key={m.id}
                  membership={m}
                  teamId={teamId}
                  companyId={companyId}
                  canManage={canManage}
                  isSelf={m.profileId === myProfile?.id}
                />
              ))}
            </ul>
          </Card>
        )}
      </Section>
    </Page>
  );
}

function AddMemberForm({
  teamId,
  companyId,
  existingMemberProfileIds,
  companyProfiles,
}: {
  teamId: string;
  companyId: string;
  existingMemberProfileIds: string[];
  companyProfiles: Array<{ id: string; displayName: string; status: string }>;
}) {
  const { mutate: addMember, isPending, error } = useAddTeamMember(teamId, companyId);
  const [profileId, setProfileId] = useState('');
  const [role, setRole] = useState<WorkspaceTeamRole>('member');

  const eligible = companyProfiles.filter(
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
  teamId,
  companyId,
  canManage,
  isSelf,
}: {
  membership: ReturnType<typeof useTeamMembers>['data'] extends (infer T)[] | undefined ? T : never;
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

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <PersonAvatar name={name} src={membership.profile?.avatarUrl} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-foreground truncate text-sm font-medium">
          {name}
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

      {canManage && !isSelf && (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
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
                description: 'They will be removed from this team.',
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
