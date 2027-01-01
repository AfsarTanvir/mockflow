'use client';

import { CloudOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

/** Shown in place of a page that couldn't be built. */
export function PageError({ retry }: { retry: () => void }) {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <EmptyState
        icon={CloudOff}
        title="We couldn't load this page"
        description="The server may be starting up or out of reach. Wait a moment, then try again."
        action={<Button onClick={() => retry()}>Try again</Button>}
        className="w-full max-w-md"
      />
    </div>
  );
}
