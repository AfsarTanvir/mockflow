import { cookies } from 'next/headers';
import type { CSSProperties, ReactNode } from 'react';
import { DashboardHeader } from '@/components/dashboard/dashboard-header';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { getActiveCompanyServer } from '@/lib/active-company';
import type { User } from '@/types';

/** Sidebar, header and content area shared by the dashboard, company and admin sections. */
export async function AppShell({
  user,
  section = 'dashboard',
  children,
}: {
  user: User;
  section?: 'dashboard' | 'admin';
  children: ReactNode;
}) {
  const sidebarOpen = (await cookies()).get('sidebar_state')?.value !== 'false';

  return (
    <SidebarProvider
      defaultOpen={sidebarOpen}
      style={{ '--app-header-h': '3.5rem', '--sidebar-width': '15rem' } as CSSProperties}
    >
      <AppSidebar
        section={section}
        initialCompany={await getActiveCompanyServer()}
        showAdmin={!!user.isSuperAdmin}
      />
      <SidebarInset className="min-w-0">
        {/* The dots and soft light of the landing page, behind the top of every page. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[28rem]">
          <div className="dot-grid absolute inset-0" />
          <div className="absolute inset-0 bg-[radial-gradient(55%_85%_at_50%_0%,var(--glow),transparent)]" />
        </div>
        <DashboardHeader user={user} />
        <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
