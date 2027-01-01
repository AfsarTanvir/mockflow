import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getScenarios,
  createScenario,
  updateScenario,
  deleteScenario,
  activateScenario,
  deactivateAllScenarios,
} from '@/services/scenarios';
import { deleteWithUndo, useWithoutDeleted } from '@/lib/pending-deletes';
import { QueryKey } from '@/types/query-key.enum';
import type { Scenario, ScenarioInput } from '@/types';

export const useScenarios = (endpointId: string) => {
  return useQuery({
    queryKey: [QueryKey.SCENARIOS, endpointId],
    queryFn: () => getScenarios(endpointId),
    select: useWithoutDeleted<Scenario>(),
    enabled: !!endpointId,
    staleTime: 30 * 1000,
  });
};

export const useCreateScenario = (endpointId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { showsError: true },
    mutationFn: (body: ScenarioInput) => createScenario(endpointId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QueryKey.SCENARIOS, endpointId] });
      queryClient.invalidateQueries({ queryKey: [QueryKey.ENDPOINT_STATUS] });
    },
  });
};

export const useUpdateScenario = (id: string, endpointId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { showsError: true },
    mutationFn: (body: Partial<ScenarioInput>) => updateScenario(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QueryKey.SCENARIOS, endpointId] });
      queryClient.invalidateQueries({ queryKey: [QueryKey.ENDPOINT_STATUS] });
      queryClient.invalidateQueries({ queryKey: [QueryKey.SCENARIO, id] });
    },
  });
};

/** Can be undone for a few seconds, see `deleteWithUndo`. */
export const useDeleteScenario = (endpointId: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync } = useMutation({
    mutationFn: (id: string) => deleteScenario(id),
    onSuccess: (_, id) => {
      queryClient.setQueryData<Scenario[]>([QueryKey.SCENARIOS, endpointId], (old = []) =>
        old.filter((s) => s.id !== id)
      );
      queryClient.invalidateQueries({ queryKey: [QueryKey.SCENARIOS, endpointId] });
      queryClient.invalidateQueries({ queryKey: [QueryKey.ENDPOINT_STATUS] });
    },
  });

  return ({ id, name }: Scenario) =>
    deleteWithUndo({
      id,
      path: `/api/scenarios/${id}`,
      message: `Deleted the scenario ${name}`,
      send: () => mutateAsync(id),
    });
};

export const useActivateScenario = (endpointId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => activateScenario(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QueryKey.SCENARIOS, endpointId] });
      queryClient.invalidateQueries({ queryKey: [QueryKey.ENDPOINT_STATUS] });
    },
  });
};

export const useDeactivateAllScenarios = (endpointId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => deactivateAllScenarios(endpointId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QueryKey.SCENARIOS, endpointId] });
      queryClient.invalidateQueries({ queryKey: [QueryKey.ENDPOINT_STATUS] });
    },
  });
};
