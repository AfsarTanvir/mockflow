'use client';

import { Mail, Trash2 } from 'lucide-react';
import { useConfirm } from '@/providers/ConfirmProvider';
import { formatRelative } from '@/lib/format';
import { Section } from '@/components/layout/page';
import { RoleBadge } from '@/components/layout/role-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { ROLE_RANK } from '@/constants/roles';
import type { ProfileRole, ProjectInvite } from '@/types';

/** Invites nobody has accepted yet, to a project or a company. */
export function OpenInvites({
  invites,
  actorRole,
  onRevoke,
}: {
  invites: ProjectInvite[];
  /** Admins and up revoke the invites to roles below their own. */
  actorRole: ProfileRole;
  onRevoke: (id: string) => void;
}) {
  const confirm = useConfirm();
  if (invites.length === 0) return null;

  async function revoke(invite: ProjectInvite) {
    const ok = await confirm({
      title: 'Revoke invite?',
      description: `The invite for ${invite.email} will be cancelled.`,
      confirmText: 'Revoke',
      destructive: true,
    });
    if (ok) onRevoke(invite.id);
  }

  return (
    <Section title={`Pending invites (${invites.length})`}>
      <Card className="divide-y overflow-hidden">
        {invites.map((invite) => (
          <div key={invite.id} className="row-hover flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="border-input text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed">
              <Mail className="size-4" />
            </span>
            <div className="min-w-0 flex-1 basis-40">
              <p className="text-foreground truncate text-sm">{invite.email}</p>
              <p className="text-muted-foreground text-xs">
                Invited {formatRelative(invite.createdAt)}, expires{' '}
                {formatRelative(invite.expiresAt)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <RoleBadge role={invite.role} />
              {invite.token && (
                <CopyButton
                  text={`${window.location.origin}/invite/${invite.token}`}
                  label="Copy invite link"
                />
              )}
              {ROLE_RANK[actorRole] >= ROLE_RANK.admin &&
                ROLE_RANK[actorRole] > ROLE_RANK[invite.role] && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Revoke the invite for ${invite.email}`}
                    title="Revoke invite"
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => revoke(invite)}
                  >
                    <Trash2 />
                  </Button>
                )}
            </div>
          </div>
        ))}
      </Card>
    </Section>
  );
}
