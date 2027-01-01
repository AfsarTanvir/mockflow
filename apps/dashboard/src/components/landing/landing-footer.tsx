import Link from 'next/link';
import { LogoMark } from '@/components/layout/logo';
import { ApiStatus } from './api-status';
import { AUTHOR } from './about';

export function LandingFooter({ signedIn }: { signedIn: boolean }) {
  const links: [string, string][] = [
    ['#features', 'Features'],
    ['#templates', 'Templates'],
    ['#how', 'How it works'],
    ...(signedIn
      ? ([['/dashboard', 'Dashboard']] as [string, string][])
      : ([
          ['/auth/login', 'Sign in'],
          ['/auth/register', 'Create an account'],
        ] as [string, string][])),
  ];

  return (
    <footer className="bg-muted/40 border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <Link href="#top" className="flex items-center gap-2.5">
          <LogoMark />
          <span className="text-foreground font-semibold tracking-tight">MockFlow</span>
        </Link>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="text-muted-foreground hover:text-foreground text-sm transition-colors"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 border-t py-5 text-xs">
          <p>
            © {new Date().getFullYear()} {AUTHOR.name}
          </p>
          <ApiStatus />
        </div>
      </div>
    </footer>
  );
}
