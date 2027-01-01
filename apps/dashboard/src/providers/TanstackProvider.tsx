'use client';

import { isServer, MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { isSignedOut, isUnreachable } from '@/http-client/api-error';
import { notifyError } from '@/lib/notify';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

function makeQueryClient() {
  return new QueryClient({
    // No action fails in silence: those whose form shows the error itself say so in `meta`.
    mutationCache: new MutationCache({
      onError: (error, _variables, _result, { meta }) => {
        if (!meta?.showsError && !isSignedOut(error)) notifyError(error.message);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        refetchOnWindowFocus: false,
        // A server that is starting up or out of reach may answer a moment later.
        retry: (failures, error) => failures < 3 && isUnreachable(error),
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

function getQueryClient() {
  if (isServer) return makeQueryClient();
  if (!browserQueryClient) browserQueryClient = makeQueryClient();
  return browserQueryClient;
}

export default function TanstackProvider({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
