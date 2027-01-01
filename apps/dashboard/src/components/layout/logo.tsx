import { cn } from '@/lib/utils';

/** The MockFlow mark: a request going out and its answer coming back. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-linear-to-br from-(--logo-from) to-(--logo-to) text-(--logo-ink) shadow-sm',
        className
      )}
    >
      <svg viewBox="0 0 20 20" fill="none" className="size-[62%]">
        <path
          d="M3 7h11m0 0-3.2-3.2M14 7l-3.2 3.2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M17 13.5H6m0 0 2.6-2.6M6 13.5l2.6 2.6"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity=".65"
        />
      </svg>
    </span>
  );
}
