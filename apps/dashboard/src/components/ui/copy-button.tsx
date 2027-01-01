'use client';

import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Copies `text`; the icon turns into a tick for a moment. */
export function CopyButton({
  text,
  label = 'Copy',
  className,
}: {
  text: string;
  /** What is copied, for screen readers and the tooltip ("Copy URL"). */
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={copied ? 'Copied' : label}
      title={label}
      className={cn('text-muted-foreground', className)}
      onClick={() =>
        // Rejects without clipboard permission (or on plain http): then nothing changes.
        navigator.clipboard?.writeText(text).then(
          () => setCopied(true),
          () => {}
        )
      }
    >
      {copied ? <Check className="text-success animate-in zoom-in-50 duration-200" /> : <Copy />}
    </Button>
  );
}
