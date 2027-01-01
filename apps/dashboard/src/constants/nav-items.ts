import {
  Building2,
  FolderOpen,
  LayoutDashboard,
  Settings,
  Sparkles,
  Users,
  UsersRound,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = {
  label: string;
  icon: LucideIcon;
  href: string;
  /** Highlight only on this exact page, not on the pages below it. */
  exact?: boolean;
  /** Opens in a new tab: a page outside the app's frame. */
  newTab?: boolean;
};

export type NavGroup = {
  label?: string;
  items: NavItem[];
};

/** The one sidebar of the dashboard and the company pages. `companySlug` is null until it is known. */
export function dashboardNavGroups(companySlug: string | null): NavGroup[] {
  return [
    {
      items: [
        { label: 'Overview', icon: LayoutDashboard, href: '/dashboard', exact: true },
        { label: 'AI assistant', icon: Sparkles, href: '/dashboard/assistant' },
      ],
    },
    {
      label: 'Build',
      items: [
        { label: 'Projects', icon: FolderOpen, href: '/dashboard/projects' },
        { label: 'Endpoints', icon: Zap, href: '/dashboard/endpoints' },
      ],
    },
    {
      label: 'People',
      items: [
        ...(companySlug
          ? [
              { label: 'Company', icon: Building2, href: `/companies/${companySlug}` },
              { label: 'Members', icon: Users, href: `/companies/${companySlug}/members` },
              { label: 'Teams', icon: UsersRound, href: `/companies/${companySlug}/teams` },
            ]
          : []),
      ],
    },
    {
      label: 'You',
      items: [{ label: 'Account', icon: Settings, href: '/dashboard/me' }],
    },
  ];
}
