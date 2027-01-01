import type { TeamVisibility } from '@/types';

export const TEAM_VISIBILITY_OPTIONS: { value: TeamVisibility; label: string }[] = [
  { value: 'private', label: 'Only its members' },
  { value: 'company_member_only', label: 'Everyone in the company' },
  { value: 'public', label: 'Anyone, if the company is public too' },
];
