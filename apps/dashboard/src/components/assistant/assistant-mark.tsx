import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

/** The assistant's picture: the brand colours with a soft glow. */
export function AssistantMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'animate-in zoom-in-75 from-primary to-info text-primary-foreground shadow-primary/30 inline-flex size-12 items-center justify-center rounded-2xl bg-linear-to-br shadow-lg duration-500',
        className
      )}
    >
      <Sparkles className="size-6" />
    </span>
  );
}
