import {
  BookOpen,
  Building2,
  Database,
  FolderOpen,
  IdCard,
  LayoutDashboard,
  Receipt,
  ScrollText,
  ShoppingCart,
  Users,
  UsersRound,
  Zap,
} from 'lucide-react';

import type { NavGroup } from '@/constants/nav-items';

export const adminNavGroups: NavGroup[] = [
  {
    items: [{ label: 'Overview', icon: LayoutDashboard, href: '/admin', exact: true }],
  },
  {
    label: 'People',
    items: [
      { label: 'Companies', icon: Building2, href: '/admin/companies' },
      { label: 'Users', icon: Users, href: '/admin/users' },
      { label: 'Profiles', icon: IdCard, href: '/admin/profiles' },
      { label: 'Teams', icon: UsersRound, href: '/admin/teams' },
    ],
  },
  {
    label: 'Mocks',
    items: [
      { label: 'Projects', icon: FolderOpen, href: '/admin/projects' },
      { label: 'Endpoints', icon: Zap, href: '/admin/endpoints' },
      { label: 'Request logs', icon: ScrollText, href: '/admin/request-logs' },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Cache', icon: Database, href: '/admin/cache' },
      {
        // Generated from the API's routes (GET /api/docs on the API server).
        // Describes MockFlow's own API, so it is offered to super-admins only.
        label: 'API reference',
        icon: BookOpen,
        href: `${process.env.NEXT_PUBLIC_API_URL}/api/docs`,
      },
    ],
  },
  {
    label: 'Commerce',
    items: [
      { label: 'Orders', icon: ShoppingCart, href: '/admin/orders' },
      { label: 'Sells', icon: Receipt, href: '/admin/sells' },
    ],
  },
];
