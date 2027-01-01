import { useQuery } from '@tanstack/react-query';
import { getOverview } from '@/services/overview';
import { QueryKey } from '@/types/query-key.enum';

/** Refreshes itself while the tab is visible, so new mock calls show up on their own. */
export const useOverview = () =>
  useQuery({
    queryKey: [QueryKey.OVERVIEW],
    queryFn: getOverview,
    staleTime: 5_000,
    refetchInterval: 15_000,
  });
