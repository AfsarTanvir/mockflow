'use client';

import { Toast } from '@base-ui/react/toast';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toasts } from '@/lib/notify';
import { cn } from '@/lib/utils';

/** Short messages in the corner, over everything else. Send one with `notify` or `notifyError`. */
export function Toaster({ children }: { children: React.ReactNode }) {
  return (
    <Toast.Provider toastManager={toasts} limit={3} timeout={6000}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed inset-x-4 bottom-4 z-60 flex flex-col gap-2 outline-none sm:left-auto sm:w-96">
          <List />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function List() {
  return Toast.useToastManager().toasts.map((toast) => {
    const failed = toast.type === 'error';
    const Icon = failed ? CircleAlert : CircleCheck;
    return (
      <Toast.Root
        key={toast.id}
        toast={toast}
        className="bg-popover text-popover-foreground rounded-lg border shadow-lg transition duration-200 data-ending-style:opacity-0 data-limited:hidden data-starting-style:translate-y-2 data-starting-style:opacity-0 motion-reduce:transition-none"
      >
        <Toast.Content className="flex items-start gap-3 p-3 text-sm">
          <Icon
            aria-hidden
            className={cn('mt-0.5 size-4 shrink-0', failed ? 'text-destructive' : 'text-success')}
          />
          <div className="min-w-0 flex-1 break-words">
            <Toast.Title className="font-medium" />
            <Toast.Description className="text-muted-foreground" />
          </div>
          <Toast.Action render={<Button variant="outline" size="xs" />} />
          <Toast.Close
            render={<Button variant="ghost" size="icon-xs" aria-label="Close message" />}
          >
            <X />
          </Toast.Close>
        </Toast.Content>
      </Toast.Root>
    );
  });
}
