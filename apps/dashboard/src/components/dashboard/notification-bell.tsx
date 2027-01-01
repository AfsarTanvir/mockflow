'use client';

import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import { usePendingInvites, useAcceptInvite } from '@/query/teams';
import { EntityIcon } from '@/components/layout/entity-icon';
import { RoleBadge } from '@/components/layout/role-badge';
import { Button } from '@/components/ui/button';
import { useDeclineAfterAsking } from '@/hooks/use-decline-invite';
import { formatRelative } from '@/lib/format';
import { inviteTarget, joinedPath } from '@/lib/invite-target';
import type { PendingInvite } from '@/types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export function NotificationBell() {
  const router = useRouter();
  const { data: invites = [] } = usePendingInvites();
  const { decline, isPending: declining } = useDeclineAfterAsking();
  const { mutate: accept, isPending, variables: acceptingToken } = useAcceptInvite();

  function join(invite: PendingInvite) {
    accept(invite.token, {
      // A project shows up in the list on screen; a company is another place.
      onSuccess: (joined) => joined.companySlug && router.push(joinedPath(joined)),
    });
  }

  const count = invites.length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            className="relative flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors outline-hidden"
            aria-label="Notifications"
          />
        }
      >
        <Bell className="h-4 w-4" />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground animate-in zoom-in text-[10px] font-bold leading-none">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <p className="text-sm font-semibold text-foreground">Invitations</p>
          {count > 0 && <span className="text-xs text-muted-foreground">{count} pending</span>}
        </div>

        {count === 0 ? (
          <div className="flex flex-col items-center px-4 py-10 text-center">
            <CheckCheck className="text-success mb-2 size-6" />
            <p className="text-muted-foreground text-sm">No invitations waiting</p>
          </div>
        ) : (
          <ul className="max-h-80 divide-y overflow-y-auto">
            {invites.map((invite) => (
              <li key={invite.token} className="space-y-3 p-4">
                <div className="flex items-center gap-3">
                  <EntityIcon name={inviteTarget(invite).name} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground text-sm font-medium wrap-anywhere">
                      {inviteTarget(invite).name}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {invite.kind === 'company' ? 'Company' : 'Project'},{' '}
                      {formatRelative(invite.createdAt)}
                    </p>
                  </div>
                  <RoleBadge role={invite.role} />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" disabled={isPending || declining} onClick={() => join(invite)}>
                    {isPending && acceptingToken === invite.token ? 'Joining…' : 'Accept'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending || declining}
                    onClick={() => decline(invite.token, invite)}
                  >
                    Decline
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => router.push(`/invite/${invite.token}`)}
                  >
                    Details
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
