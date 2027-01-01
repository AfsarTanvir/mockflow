'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, Shield } from 'lucide-react';
import { LogoMark } from '@/components/layout/logo';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar';
import { adminNavGroups } from '@/constants/admin-nav-items';
import { dashboardNavGroups, type NavGroup, type NavItem } from '@/constants/nav-items';
import { useActiveCompanySlug } from '@/hooks/use-active-company';
import { cn } from '@/lib/utils';

/** "/dashboard/team" must not light up on "/dashboard/teams", so match whole path segments. */
function isActive(item: NavItem, pathname: string) {
  return pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`));
}

/** The app's sidebar: the dashboard's links, or the admin console's. */
export function AppSidebar({
  section,
  showAdmin = false,
}: {
  section: 'dashboard' | 'admin';
  /** Super-admins get a way into the admin console. */
  showAdmin?: boolean;
}) {
  const pathname = usePathname();
  const companySlug = useActiveCompanySlug();
  const { setOpenMobile } = useSidebar();

  const groups: NavGroup[] =
    section === 'admin'
      ? [
          { items: [{ label: 'Back to dashboard', icon: ArrowLeft, href: '/dashboard' }] },
          ...adminNavGroups,
        ]
      : [
          ...dashboardNavGroups(companySlug),
          ...(showAdmin
            ? [{ label: 'Platform', items: [{ label: 'Admin', icon: Shield, href: '/admin' }] }]
            : []),
        ];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 justify-center px-3.5 group-data-[collapsible=icon]:px-2.5">
        <Link
          href="/dashboard"
          onClick={() => setOpenMobile(false)}
          className="flex items-center gap-2.5 overflow-hidden rounded-md outline-hidden focus-visible:underline"
        >
          <LogoMark />
          <span className="text-foreground font-semibold tracking-tight whitespace-nowrap transition-opacity group-data-[collapsible=icon]:opacity-0">
            MockFlow
          </span>
          {section === 'admin' && (
            <span className="bg-primary/10 text-primary rounded-md px-1.5 py-0.5 text-[11px] font-medium group-data-[collapsible=icon]:hidden">
              Admin
            </span>
          )}
        </Link>
      </SidebarHeader>

      <SidebarContent className="gap-1 pb-4">
        {groups.map((group, i) => (
          <SidebarGroup key={group.label ?? i} className="py-1">
            {group.label && (
              <SidebarGroupLabel className="text-muted-foreground">{group.label}</SidebarGroupLabel>
            )}
            <SidebarMenu className="gap-0.5">
              {group.items.map((item) => {
                const active = isActive(item, pathname);
                return (
                  <SidebarMenuItem key={item.label}>
                    <SidebarMenuButton
                      render={
                        <Link
                          href={item.href}
                          {...(item.newTab && { target: '_blank', prefetch: false })}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setOpenMobile(false)}
                        />
                      }
                      isActive={active}
                      tooltip={item.label}
                      className={cn(
                        'text-muted-foreground hover:text-foreground relative transition-colors [&_svg]:transition-transform hover:[&_svg]:scale-110',
                        'before:bg-primary before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:scale-y-0 before:rounded-full before:transition-transform before:duration-300',
                        'data-active:bg-primary/10 data-active:text-primary data-active:hover:bg-primary/15 data-active:hover:text-primary data-active:before:scale-y-100'
                      )}
                    >
                      <item.icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
