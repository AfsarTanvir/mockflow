import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A native <select> that looks like the other fields. `className` sizes the whole control. */
function Select({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <span data-slot="select" className={cn('relative inline-flex min-w-0', className)}>
      <select
        className="border-input dark:bg-input/30 text-foreground bg-transparent focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive h-9 w-full min-w-0 cursor-pointer appearance-none truncate rounded-lg border pr-8 pl-3 text-sm transition-colors outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 [&>option]:bg-popover [&>option]:text-popover-foreground"
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2" />
    </span>
  );
}

export { Select };
