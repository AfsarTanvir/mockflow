import Link from 'next/link';
import { MethodBadge } from '@/components/dashboard/method-badge';
import { StatusCode } from '@/components/dashboard/status-code';
import { formatRelative } from '@/lib/format';
import type { Overview } from '@/types';

/** The newest calls to any of the user's mocks. New ones ease in as they arrive. */
export function LatestRequests({ latest }: { latest: Overview['latest'] }) {
  return (
    <ul className="-mx-2">
      {latest.map((r) => (
        <li key={r.id} className="animate-in fade-in slide-in-from-top-2 duration-500">
          <Link
            href={`/dashboard/projects/${r.project.id}?tab=logs`}
            className="hover:bg-muted/70 focus-visible:bg-muted flex items-center gap-3 rounded-lg px-2 py-2 outline-hidden transition-colors"
          >
            <MethodBadge method={r.method} />
            <span className="min-w-0 flex-1">
              <span className="text-foreground block truncate font-mono text-[13px]">{r.path}</span>
              <span className="text-muted-foreground block truncate text-xs">
                {r.project.name} · {formatRelative(r.createdAt)}
              </span>
            </span>
            <StatusCode code={r.statusCode} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
