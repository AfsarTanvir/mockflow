import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  getEndpoints,
  getEndpointStatus,
  getMyEndpoints,
  createEndpoint,
  updateEndpoint,
  deleteEndpoint,
  toggleEndpoint,
  type MyEndpointFilters,
} from '@/services/endpoints';
import { deleteWithUndo, useWithoutDeleted } from '@/lib/pending-deletes';
import { QueryKey } from '@/types/query-key.enum';
import type { Endpoint } from '@/types';

export const useEndpoints = (projectId: string) => {
  return useQuery({
    queryKey: [QueryKey.ENDPOINTS, projectId],
    queryFn: () => getEndpoints(projectId),
    select: useWithoutDeleted<Endpoint>(),
    staleTime: 2 * 60 * 1000,
    enabled: !!projectId,
  });
};

/** What each endpoint is doing right now. Asked again every 30 s while the page is in view. */
export const useEndpointStatus = (projectId: string) => {
  return useQuery({
    queryKey: [QueryKey.ENDPOINT_STATUS, projectId],
    queryFn: () => getEndpointStatus(projectId),
    enabled: !!projectId,
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000,
  });
};

/** Pages add up via `fetchNextPage()`. The last results stay while a new search loads. */
export const useMyEndpoints = (filters: MyEndpointFilters) => {
  return useInfiniteQuery({
    queryKey: [QueryKey.MY_ENDPOINTS, filters],
    queryFn: ({ pageParam }) =>
      getMyEndpoints({ ...filters, cursor: pageParam ?? undefined, limit: 50 }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.meta.nextCursor,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });
};

type CreatePayload = Parameters<typeof createEndpoint>[1];
type UpdatePayload = Parameters<typeof updateEndpoint>[1];

export const useCreateEndpoint = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { showsError: true },
    mutationFn: (body: CreatePayload) => createEndpoint(projectId, body),
    onSuccess: (endpoint) => {
      queryClient.setQueryData<Endpoint[]>([QueryKey.ENDPOINTS, projectId], (old = []) => [
        ...old,
        endpoint,
      ]);
      // A new, more specific endpoint can take over a scheduled call's path.
      queryClient.invalidateQueries({ queryKey: [QueryKey.SCHEDULED_CALLS, projectId] });
      queryClient.invalidateQueries({ queryKey: [QueryKey.MY_ENDPOINTS] });
    },
  });
};

export const useUpdateEndpoint = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { showsError: true },
    mutationFn: ({ id, ...body }: { id: string } & UpdatePayload) => updateEndpoint(id, body),
    onSuccess: (updated) => {
      queryClient.setQueryData<Endpoint[]>([QueryKey.ENDPOINTS, projectId], (old = []) =>
        old.map((e) => (e.id === updated.id ? updated : e))
      );
      // Which endpoint serves a scheduled call can change with any endpoint edit.
      queryClient.invalidateQueries({ queryKey: [QueryKey.SCHEDULED_CALLS, projectId] });
      queryClient.invalidateQueries({ queryKey: [QueryKey.MY_ENDPOINTS] });
    },
  });
};

/** Can be undone for a few seconds, see `deleteWithUndo`. */
export const useDeleteEndpoint = (projectId: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync } = useMutation({
    mutationFn: (id: string) => deleteEndpoint(id),
    onSuccess: (_, id) => {
      queryClient.setQueryData<Endpoint[]>([QueryKey.ENDPOINTS, projectId], (old = []) =>
        old.filter((e) => e.id !== id)
      );
      // Which endpoint serves a scheduled call can change with any endpoint edit.
      queryClient.invalidateQueries({ queryKey: [QueryKey.SCHEDULED_CALLS, projectId] });
      queryClient.invalidateQueries({ queryKey: [QueryKey.MY_ENDPOINTS] });
    },
  });

  return ({ id, method, path }: Endpoint) =>
    deleteWithUndo({
      id,
      path: `/api/endpoints/${id}`,
      message: `Deleted ${method} ${path}`,
      send: () => mutateAsync(id),
    });
};

export const useToggleEndpoint = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => toggleEndpoint(id),
    onSuccess: (updated) => {
      queryClient.setQueryData<Endpoint[]>([QueryKey.ENDPOINTS, projectId], (old = []) =>
        old.map((e) => (e.id === updated.id ? updated : e))
      );
      // Which endpoint serves a scheduled call can change with any endpoint edit.
      queryClient.invalidateQueries({ queryKey: [QueryKey.SCHEDULED_CALLS, projectId] });
      queryClient.invalidateQueries({ queryKey: [QueryKey.MY_ENDPOINTS] });
    },
  });
};
