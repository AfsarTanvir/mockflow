import Link from 'next/link';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * The frame of every page inside the app shell. One width and one set of
 * margins, so the left edge never moves while navigating.
 */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8', className)}>
      {children}
    </div>
  );
}

export type Crumb = { href: string; label: string };

function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
        {crumbs.map((c, i) => (
          <li key={c.href} className="flex min-w-0 items-center gap-1.5">
            <Link
              href={c.href}
              className="hover:text-foreground max-w-56 truncate transition-colors"
            >
              {c.label}
            </Link>
            {i < crumbs.length - 1 && (
              <ChevronRight aria-hidden className="size-3.5 shrink-0 opacity-60" />
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({
  title,
  description,
  back,
  media,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** The page above this one, or the whole way down to it (shown as breadcrumbs). */
  back?: Crumb | Crumb[];
  /** Avatar or icon left of the title. */
  media?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="space-y-3">
      {Array.isArray(back) && <Breadcrumbs crumbs={back} />}
      {back && !Array.isArray(back) && (
        <Link
          href={back.href}
          className="group text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors"
        >
          <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          {media}
          <div className="min-w-0 space-y-1">
            <h1 className="text-foreground text-2xl font-semibold tracking-tight text-balance break-words">
              {title}
            </h1>
            {description && <div className="text-muted-foreground text-sm">{description}</div>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/** A titled part of a page (a list, a table). */
export function Section({
  title,
  action,
  children,
  className,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h2 className="text-foreground text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** One group of settings: what it is on the left, the form in a card on the right. */
export function SettingsSection({
  title,
  description,
  children,
  tone = 'default',
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  tone?: 'default' | 'danger';
}) {
  return (
    <section className="grid gap-3 border-t pt-6 first:border-t-0 first:pt-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-10">
      <div className="space-y-1">
        <h2
          className={cn(
            'text-sm font-semibold',
            tone === 'danger' ? 'text-destructive' : 'text-foreground'
          )}
        >
          {title}
        </h2>
        {description && (
          <div className="text-muted-foreground max-w-prose text-sm">{description}</div>
        )}
      </div>
      <div
        className={cn(
          'surface min-w-0 p-5',
          tone === 'danger' && 'border-destructive/30 [--edge:var(--destructive)]'
        )}
      >
        {children}
      </div>
    </section>
  );
}
