'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Fades its children up the first time they scroll into view. Hidden only
 * after mount, so without JS (or before hydration) the content is visible.
 */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.dataset.reveal = 'hidden';
    el.style.transitionDelay = `${delay}ms`;
    const io = new IntersectionObserver(
      (entries) => {
        // A busy browser hands over several at once, the newest last.
        if (!entries.some((entry) => entry.isIntersecting)) return;
        el.dataset.reveal = 'shown';
        io.disconnect();
      },
      // Everything above the screen counts as seen: a jump to #how skips it.
      { rootMargin: '100000px 0px -10% 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [delay]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
