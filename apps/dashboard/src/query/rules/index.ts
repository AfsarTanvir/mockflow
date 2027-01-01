import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRules, createRule, updateRule, deleteRule } from '@/services/rules';
import { deleteWithUndo, useWithoutDeleted } from '@/lib/pending-deletes';
import { QueryKey } from '@/types/query-key.enum';
import type { ScenarioRule, ScenarioRuleInput } from '@/types';

export const useRules = (scenarioId: string) => {
  return useQuery({
    queryKey: [QueryKey.RULES, scenarioId],
    queryFn: () => getRules(scenarioId),
    select: useWithoutDeleted<ScenarioRule>(),
    enabled: !!scenarioId,
    staleTime: 30 * 1000,
  });
};

export const useCreateRule = (scenarioId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { showsError: true },
    mutationFn: (body: ScenarioRuleInput) => createRule(scenarioId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QueryKey.RULES, scenarioId] });
    },
  });
};

export const useUpdateRule = (scenarioId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<ScenarioRuleInput> }) =>
      updateRule(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QueryKey.RULES, scenarioId] });
    },
  });
};

/** Can be undone for a few seconds, see `deleteWithUndo`. */
export const useDeleteRule = (scenarioId: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync } = useMutation({
    mutationFn: (id: string) => deleteRule(id),
    onSuccess: (_, id) => {
      queryClient.setQueryData<ScenarioRule[]>([QueryKey.RULES, scenarioId], (old = []) =>
        old.filter((r) => r.id !== id)
      );
    },
  });

  return ({ id, source, field }: ScenarioRule) =>
    deleteWithUndo({
      id,
      path: `/api/rules/${id}`,
      message: `Deleted the rule on ${source} ${field}`,
      send: () => mutateAsync(id),
    });
};
