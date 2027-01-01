import {
  Building2,
  FolderOpen,
  LayoutDashboard,
  Settings,
  Share2,
  Sparkles,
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

/** The dashboard's sidebar. `companySlug` is null until the active company is known. */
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
          ? [{ label: 'Company', icon: Building2, href: `/companies/${companySlug}` }]
          : []),
        { label: 'Teams', icon: UsersRound, href: '/dashboard/teams' },
        { label: 'Memberships', icon: Share2, href: '/dashboard/team' },
      ],
    },
    {
      label: 'You',
      items: [{ label: 'Account', icon: Settings, href: '/dashboard/me' }],
    },
  ];
}
