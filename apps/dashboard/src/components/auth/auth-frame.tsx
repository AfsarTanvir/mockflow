import Link from 'next/link';
import type { ReactNode } from 'react';
import { LogoMark } from '@/components/layout/logo';
import { MockDemo } from '@/components/landing/mock-demo';
import { ThemeToggle } from '@/components/ui/theme-toggle';

/**
 * The frame of the pages outside the app (sign in, onboarding, invites): the
 * form on the left, on wide screens an example of what MockFlow does beside it.
 */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background grid min-h-[calc(100svh-var(--banner-h,0px))] lg:grid-cols-2">
      <div className="relative flex min-w-0 flex-col px-4 sm:px-8">
        {/* Without the panel beside it, the form gets the dots and light itself. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-96 lg:hidden">
          <div className="dot-grid absolute inset-0" />
          <div className="absolute inset-0 bg-[radial-gradient(75%_85%_at_50%_0%,var(--glow),transparent)]" />
        </div>
        <header className="relative flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark />
            <span className="text-foreground font-semibold tracking-tight">MockFlow</span>
          </Link>
          <ThemeToggle />
        </header>
        <main className="relative flex flex-1 items-center justify-center py-8 pb-24">
          <div className="w-full max-w-sm">{children}</div>
        </main>
      </div>

      <aside className="bg-muted/40 relative hidden items-center justify-center overflow-hidden border-l p-12 lg:flex">
        <div aria-hidden className="dot-grid absolute inset-0" />
        <div
          aria-hidden
          className="animate-float bg-primary/20 absolute -top-24 right-0 size-96 rounded-full blur-3xl"
        />
        <div
          aria-hidden
          className="animate-float bg-info/15 absolute -bottom-32 -left-16 size-80 rounded-full blur-3xl [animation-delay:-3s]"
        />
        <div className="relative w-full max-w-lg space-y-8">
          <div className="space-y-2">
            <p className="text-foreground text-2xl font-semibold tracking-tight text-balance">
              Build against an API that isn&apos;t there yet
            </p>
            <p className="text-muted-foreground">
              Describe an endpoint and call it right away, with data that looks real.
            </p>
          </div>
          <MockDemo compact />
        </div>
      </aside>
    </div>
  );
}
