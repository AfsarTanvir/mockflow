'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import { tabClass, useOpenTabInView } from '@/components/ui/tabs';

/** Tabs that are pages of their own. `exact` tabs are active on their page only. */
export function LinkTabs({
  tabs,
  label,
}: {
  tabs: { href: string; label: string; icon?: LucideIcon; exact?: boolean }[];
  label: string;
}) {
  const pathname = usePathname();
  const row = useOpenTabInView<HTMLElement>(pathname);
  return (
    <nav
      ref={row}
      aria-label={label}
      className="no-scrollbar -mx-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0"
    >
      <div className="flex w-max gap-1">
        {tabs.map(({ href, label: text, icon: Icon, exact }) => {
          const active = pathname === href || (!exact && pathname.startsWith(`${href}/`));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={tabClass(active)}
            >
              {Icon && <Icon className="size-4" />}
              {text}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
