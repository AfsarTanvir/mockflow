import * as React from 'react';
import { cn } from '@/lib/utils';

/** A native checkbox in the theme's colour. Give it a name: use CheckboxField, or wrap it in a label. */
function Checkbox({ className, ...props }: Omit<React.ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="checkbox"
      data-slot="checkbox"
      className={cn(
        'accent-primary focus-visible:ring-ring/50 size-4 shrink-0 cursor-pointer rounded-sm outline-hidden focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  );
}

/** A checkbox with its text, which is clickable too. `className` styles the whole line. */
function CheckboxField({
  label,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Checkbox>, 'children'> & { label: React.ReactNode }) {
  return (
    <label className={cn('flex w-fit cursor-pointer items-center gap-2 text-sm', className)}>
      <Checkbox {...props} />
      <span>{label}</span>
    </label>
  );
}

export { Checkbox, CheckboxField };
