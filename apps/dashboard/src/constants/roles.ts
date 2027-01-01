import type { ProfileRole } from '@/types';

/** Who stands above whom, in a company and in a project. Same order as the API's. */
export const ROLE_RANK: Record<ProfileRole, number> = { viewer: 0, member: 1, admin: 2, owner: 3 };

const ASSIGNABLE = ['admin', 'member', 'viewer'] as const;
export type AssignableRole = (typeof ASSIGNABLE)[number];

/** The roles someone may give to others: those below their own. */
export const rolesBelow = (role: ProfileRole) =>
  ASSIGNABLE.filter((r) => ROLE_RANK[r] < ROLE_RANK[role]);
