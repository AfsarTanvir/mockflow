'use client';

import { Building2, LogOut, User } from 'lucide-react';
import { NotificationBell } from './notification-bell';
import { CompanySwitcher } from './company-switcher';
import { useRouter } from 'next/navigation';
import { useSignOut } from '@/query/auth';
import { getActiveCompanyClient } from '@/lib/active-company';
import type { User as UserType } from '@/types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PersonAvatar } from '@/components/layout/person-avatar';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { Separator } from '@/components/ui/separator';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export function DashboardHeader({ user }: { user: UserType }) {
  const router = useRouter();
  const { mutate: signOut, isPending } = useSignOut();

  return (
    <header className="bg-background/65 sticky top-[var(--banner-h,0px)] z-50 flex h-14 w-full items-center gap-2 border-b px-3 backdrop-blur-md sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
        <Separator orientation="vertical" className="h-5" />
        <CompanySwitcher />
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <ThemeToggle />
        <NotificationBell />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                aria-label="Account menu"
                className="hover:ring-primary/30 focus-visible:ring-ring/50 ml-1 rounded-full ring-3 ring-transparent outline-hidden transition-shadow"
              />
            }
          >
            <PersonAvatar name={user.name} src={user.avatarUrl} className="size-8" />
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" className="w-52" sideOffset={4}>
            <div className="flex items-center gap-3 px-2 py-2.5">
              <PersonAvatar name={user.name} src={user.avatarUrl} />
              <div className="min-w-0">
                <p className="text-foreground truncate text-sm font-semibold">{user.name}</p>
                <p className="text-muted-foreground truncate text-xs">{user.email}</p>
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push('/dashboard/me')}>
              <User className="mr-2 h-4 w-4" />
              Account
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                const slug = getActiveCompanyClient();
                router.push(slug ? `/companies/${slug}/me` : '/dashboard');
              }}
            >
              <Building2 className="mr-2 h-4 w-4" />
              Company profile
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => signOut()}
              disabled={isPending}
              className="text-destructive focus:text-destructive"
            >
              <LogOut className="mr-2 h-4 w-4" />
              {isPending ? 'Signing out…' : 'Sign out'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
