'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Mail, Trash2, UserMinus, UserPlus } from 'lucide-react';
import {
  useTeam,
  useInviteMember,
  useUpdateMemberRole,
  useRemoveMember,
  useRevokeInvite,
} from '@/query/teams';
import { inviteMemberSchema, type InviteMemberInput } from '@/schema/teams';
import { useConfirm } from '@/providers/ConfirmProvider';
import type { TeamRole } from '@/types';
import { formatRelative } from '@/lib/format';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Section } from '@/components/layout/page';
import { PersonAvatar } from '@/components/layout/person-avatar';
import { RoleBadge } from '@/components/layout/role-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const ROLE_RANK: Record<TeamRole, number> = {
  viewer: 0,
  member: 1,
  admin: 2,
  owner: 3,
};

type TeamPanelProps = {
  projectId: string;
  currentUserId: string;
};

export function TeamPanel({ projectId, currentUserId }: TeamPanelProps) {
  const { data: team, error } = useTeam(projectId);
  const { mutate: invite, isPending: inviting, error: inviteError } = useInviteMember(projectId);
  const role = useUpdateMemberRole(projectId);
  const remove = useRemoveMember(projectId);
  const revoke = useRevokeInvite(projectId);
  const confirm = useConfirm();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteMemberInput>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: { email: '', role: 'member' },
  });

  const canManage = team ? ROLE_RANK[team.currentUserRole] >= ROLE_RANK['admin'] : false;

  function handleInvite(data: InviteMemberInput) {
    invite(data, { onSuccess: () => reset() });
  }

  function getInviteUrl(token: string) {
    return `${window.location.origin}/invite/${token}`;
  }

  if (!team) {
    return error ? <Alert variant="destructive">{error.message}</Alert> : <ListSkeleton rows={3} />;
  }

  const actionError = role.error ?? remove.error ?? revoke.error;

  const roleOptions = (
    <>
      <option value="viewer">Viewer</option>
      <option value="member">Member</option>
      {team.currentUserRole === 'owner' && <option value="admin">Admin</option>}
    </>
  );

  return (
    <div className="space-y-6">
      {actionError && <Alert variant="destructive">{actionError.message}</Alert>}

      {/* Invite form: owner/admin only */}
      {canManage && (
        <Card className="p-5">
          <h2 className="text-foreground text-sm font-semibold">Invite someone</h2>
          <p className="text-muted-foreground mt-1 mb-4 text-sm">
            They get a link by email. You can also copy it below.
          </p>
          <form onSubmit={handleSubmit(handleInvite)} noValidate className="space-y-3">
            {inviteError && <Alert variant="destructive">{inviteError.message}</Alert>}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="flex-1">
                <Input
                  type="email"
                  aria-label="Email"
                  {...register('email')}
                  placeholder="colleague@example.com"
                  aria-invalid={!!errors.email}
                />
                {errors.email && (
                  <p className="text-destructive mt-1.5 text-xs">{errors.email.message}</p>
                )}
              </div>
              <div className="flex gap-3">
                <Select aria-label="Role" {...register('role')} className="w-32">
                  {roleOptions}
                </Select>
                <Button type="submit" disabled={inviting} className="min-w-20 flex-1">
                  {inviting ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <>
                      <UserPlus /> Invite
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </Card>
      )}

      <Section title={`Members (${team.members.length})`}>
        <Card className="stagger divide-y">
          {team.members.map((member) => {
            const isSelf = member.user.id === currentUserId;
            const canAct = canManage && member.role !== 'owner' && !isSelf;
            const saving = role.isPending && role.variables.memberId === member.id;
            return (
              <div key={member.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <PersonAvatar name={member.user.name} />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-foreground truncate text-sm font-medium">
                    {member.user.name}
                    {isSelf && <span className="text-muted-foreground ml-1.5 text-xs">(you)</span>}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">{member.user.email}</p>
                </div>
                {canAct ? (
                  <div className="flex items-center gap-1">
                    <Select
                      aria-label={`Role of ${member.user.name}`}
                      value={saving ? role.variables.body.role : member.role}
                      disabled={saving}
                      className="w-28"
                      onChange={(e) => {
                        remove.reset();
                        revoke.reset();
                        role.mutate({
                          memberId: member.id,
                          body: { role: e.target.value as Exclude<TeamRole, 'owner'> },
                        });
                      }}
                    >
                      {roleOptions}
                      {/* Only the owner can make someone an admin, but an admin's role still has to read right. */}
                      {member.role === 'admin' && team.currentUserRole !== 'owner' && (
                        <option value="admin" disabled>
                          Admin
                        </option>
                      )}
                    </Select>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${member.user.name}`}
                      title="Remove member"
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Remove member?',
                          description: `${member.user.name} will lose access to this project.`,
                          confirmText: 'Remove',
                          destructive: true,
                        });
                        if (!ok) return;
                        role.reset();
                        revoke.reset();
                        remove.mutate(member.id);
                      }}
                    >
                      <UserMinus />
                    </Button>
                  </div>
                ) : (
                  <RoleBadge role={member.role} />
                )}
              </div>
            );
          })}
        </Card>
      </Section>

      {team.invites.length > 0 && (
        <Section title={`Pending invites (${team.invites.length})`}>
          <Card className="divide-y">
            {team.invites.map((invite) => (
              <div key={invite.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="border-input text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed">
                  <Mail className="size-4" />
                </span>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-foreground truncate text-sm">{invite.email}</p>
                  <p className="text-muted-foreground text-xs">
                    Invited {formatRelative(invite.createdAt)}
                  </p>
                </div>
                <RoleBadge role={invite.role} />
                <CopyButton text={getInviteUrl(invite.token)} label="Copy invite link" />
                {canManage && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Revoke the invite for ${invite.email}`}
                    title="Revoke invite"
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Revoke invite?',
                        description: `The invite for ${invite.email} will be cancelled.`,
                        confirmText: 'Revoke',
                        destructive: true,
                      });
                      if (!ok) return;
                      role.reset();
                      remove.reset();
                      revoke.mutate(invite.id);
                    }}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            ))}
          </Card>
        </Section>
      )}
    </div>
  );
}
