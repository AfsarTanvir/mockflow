'use client';

import { PageError } from '@/components/layout/page-error';

/** Also for the frame around the signed-in pages, which needs the server too. */
export default function Error({ retry }: { retry: () => void }) {
  return (
    <div className="bg-background flex min-h-svh">
      <PageError retry={retry} />
    </div>
  );
}
