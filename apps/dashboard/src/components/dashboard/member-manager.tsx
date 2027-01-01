'use client';

import Link from 'next/link';
import { Ban, Crown, MoreHorizontal, RotateCcw, UserMinus } from 'lucide-react';
import { PersonAvatar } from '@/components/layout/person-avatar';
import { RoleBadge } from '@/components/layout/role-badge';
import { Section } from '@/components/layout/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select } from '@/components/ui/select';
import { ROLE_RANK, rolesBelow, type AssignableRole } from '@/constants/roles';
import { notify } from '@/lib/notify';
import { useConfirm } from '@/providers/ConfirmProvider';
import { useTransferOwnership } from '@/query/companies';
import {
  useChangeProfileRole,
  useReactivateProfile,
  useRemoveProfile,
  useSuspendProfile,
} from '@/query/profiles';
import type { Profile } from '@/types';

type Actor = { id: string; role: Profile['role'] };

/** The company's people as owners and admins see them: with roles and actions to change. */
export function MemberManager({
  slug,
  members,
  me,
}: {
  slug: string;
  members: Profile[];
  me: Actor;
}) {
  const sorted = [...members].sort((a, b) => ROLE_RANK[b.role] - ROLE_RANK[a.role]);
  return (
    <Section title={`Members (${members.length})`}>
      <Card className="overflow-hidden">
        <ul className="stagger divide-y">
          {sorted.map((m) => (
            <MemberRow key={m.id} member={m} slug={slug} me={me} />
          ))}
        </ul>
      </Card>
    </Section>
  );
}

function MemberRow({ member, slug, me }: { member: Profile; slug: string; me: Actor }) {
  const { id, companyId, displayName: name, role } = member;
  const isSelf = id === me.id;
  const suspended = member.status === 'suspended';
  // Same rule as the API: you manage the people below you.
  const canManage = ROLE_RANK[me.role] > ROLE_RANK[role];

  const change = useChangeProfileRole(companyId);
  const suspend = useSuspendProfile(companyId);
  const reactivate = useReactivateProfile(companyId);
  const remove = useRemoveProfile(companyId);
  const transfer = useTransferOwnership(companyId);
  const busy = [change, suspend, reactivate, remove, transfer].some((m) => m.isPending);
  const confirm = useConfirm();

  async function handleSuspend() {
    const ok = await confirm({
      title: `Suspend ${name}?`,
      description:
        "They can't open this company until you bring them back. They keep their role and teams.",
      confirmText: 'Suspend',
      destructive: true,
    });
    if (ok) suspend.mutate(id);
  }

  async function handleRemove() {
    const ok = await confirm({
      title: `Remove ${name}?`,
      description:
        'They lose access to this company and are taken out of all its teams. To get them back, send a new invite.',
      confirmText: 'Remove',
      destructive: true,
    });
    if (ok) remove.mutate(id, { onSuccess: () => notify(`${name} was removed`) });
  }

  async function handleTransfer() {
    const ok = await confirm({
      title: `Make ${name} the owner?`,
      description:
        'They get full control, including deleting the company. You become an admin, and only they can make you the owner again.',
      confirmText: 'Make owner',
      destructive: true,
    });
    if (!ok) return;
    transfer.mutate(
      { newOwnerProfileId: id },
      { onSuccess: () => notify(`${name} is now the owner`) }
    );
  }

  return (
    <li className="row-hover flex flex-wrap items-center gap-3 px-4 py-3">
      <PersonAvatar
        name={name}
        src={member.avatarUrl}
        className={suspended ? 'opacity-50' : undefined}
      />
      <div className="min-w-0 flex-1 basis-20">
        <p className="text-foreground truncate text-sm font-medium">
          <Link
            href={`/companies/${slug}/members/${id}`}
            className="hover:text-primary transition-colors hover:underline"
          >
            {name}
          </Link>
          {isSelf && <span className="text-muted-foreground ml-1.5 text-xs">(you)</span>}
        </p>
        {suspended ? (
          <Badge variant="warning" className="mt-1">
            Suspended
          </Badge>
        ) : (
          member.jobTitle && (
            <p className="text-muted-foreground truncate text-xs">{member.jobTitle}</p>
          )
        )}
      </div>
      {canManage ? (
        <div className="flex items-center gap-1">
          <Select
            aria-label={`Role of ${name}`}
            value={change.isPending ? change.variables.role : role}
            disabled={busy}
            className="w-28"
            onChange={(e) => change.mutate({ id, role: e.target.value as AssignableRole })}
          >
            {rolesBelow(me.role).map((r) => (
              <option key={r} value={r}>
                {r[0].toUpperCase() + r.slice(1)}
              </option>
            ))}
          </Select>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={busy}
                  aria-label={`Actions for ${name}`}
                />
              }
            >
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {me.role === 'owner' && !suspended && (
                <>
                  <DropdownMenuItem onClick={handleTransfer}>
                    <Crown /> Make owner
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              {suspended ? (
                <DropdownMenuItem onClick={() => reactivate.mutate(id)}>
                  <RotateCcw /> Bring back
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={handleSuspend}>
                  <Ban /> Suspend
                </DropdownMenuItem>
              )}
              <DropdownMenuItem variant="destructive" onClick={handleRemove}>
                <UserMinus /> Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : (
        <RoleBadge role={role} />
      )}
    </li>
  );
}
