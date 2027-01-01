'use client';

import { inviteTarget } from '@/lib/invite-target';
import { notify } from '@/lib/notify';
import { useConfirm } from '@/providers/ConfirmProvider';
import { useDeclineInvite } from '@/query/teams';
import type { InviteInfo } from '@/types';

/** Turns an invite down after asking whether they are sure. */
export function useDeclineAfterAsking() {
  const confirm = useConfirm();
  const { mutate, isPending } = useDeclineInvite();

  async function decline(token: string, invite: InviteInfo, onDone?: () => void) {
    const { name } = inviteTarget(invite);
    const ok = await confirm({
      title: 'Decline this invite?',
      description: `It is removed. To join ${name} later, you need a new one.`,
      confirmText: 'Decline',
      destructive: true,
    });
    if (!ok) return;
    mutate(token, {
      onSuccess: () => {
        notify(`You declined the invite to ${name}`);
        onDone?.();
      },
    });
  }

  return { decline, isPending };
}
