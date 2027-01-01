import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const TONES = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/10 text-success',
  destructive: 'bg-destructive/10 text-destructive',
};

/** Title and one line of text above an auth form, or the whole message of a status page. */
export function AuthHeading({
  title,
  children,
  icon: Icon,
  tone = 'primary',
  spin,
}: {
  title: string;
  children?: ReactNode;
  icon?: LucideIcon;
  tone?: keyof typeof TONES;
  spin?: boolean;
}) {
  return (
    <div className="mb-7 space-y-2">
      {Icon && (
        <span
          className={cn(
            'animate-in zoom-in-75 mb-5 flex size-12 items-center justify-center rounded-2xl duration-500',
            TONES[tone]
          )}
        >
          <Icon className={cn('size-6', spin && 'animate-spin')} />
        </span>
      )}
      <h1 className="text-foreground text-2xl font-semibold tracking-tight">{title}</h1>
      {children && <div className="text-muted-foreground text-sm">{children}</div>}
    </div>
  );
}

export const authLinkClass = 'text-primary font-medium underline-offset-4 hover:underline';
