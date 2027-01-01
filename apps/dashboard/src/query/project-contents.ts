import type { QueryClient } from '@tanstack/react-query';
import { QueryKey } from '@/types/query-key.enum';

/** After an import or a restore: everything that shows a project's endpoints, or what hangs off them. */
export function refreshProjectContents(queryClient: QueryClient, projectId: string) {
  for (const queryKey of [
    [QueryKey.ENDPOINTS, projectId],
    [QueryKey.ENDPOINT_STATUS, projectId],
    [QueryKey.MY_ENDPOINTS],
    [QueryKey.SCENARIOS],
    [QueryKey.RULES],
    // Which endpoint serves a scheduled call may have changed.
    [QueryKey.SCHEDULED_CALLS, projectId],
    [QueryKey.VERSIONS, projectId],
    [QueryKey.OVERVIEW],
  ]) {
    queryClient.invalidateQueries({ queryKey });
  }
}
