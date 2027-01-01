'use client';

import { useState } from 'react';
import {
  useScenarios,
  useCreateScenario,
  useUpdateScenario,
  useDeleteScenario,
  useActivateScenario,
  useDeactivateAllScenarios,
} from '@/query/scenarios';
import { ScenarioForm } from './scenario-form';
import { RulesEditor } from './rules-editor';
import { useConfirm } from '@/providers/ConfirmProvider';
import type { Scenario, ScenarioInput } from '@/types';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Badge } from '@/components/ui/badge';

type Props = {
  endpointId: string;
  canWrite: boolean;
};

function OverrideChips({ s }: { s: Scenario }) {
  const chips: string[] = [];
  if (s.statusCode != null) chips.push(`status ${s.statusCode}`);
  if (s.responseBody != null) chips.push('body');
  if (s.responseHeaders != null) chips.push('headers');
  if (s.delayMs != null) {
    chips.push(
      s.delayMaxMs != null ? `delay ${s.delayMs}-${s.delayMaxMs}ms` : `delay ${s.delayMs}ms`
    );
  }
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {chips.map((c) => (
        <span
          key={c}
          className="text-[10px] font-medium bg-muted text-muted-foreground px-1.5 py-0.5 rounded font-mono"
        >
          {c}
        </span>
      ))}
    </div>
  );
}

export function ScenariosManager({ endpointId, canWrite }: Props) {
  const { data: scenarios = [], isLoading } = useScenarios(endpointId);

  const {
    mutate: createScenario,
    isPending: creating,
    error: createError,
  } = useCreateScenario(endpointId);
  const { mutate: deleteScenario } = useDeleteScenario(endpointId);
  const { mutate: activateScenario, isPending: activating } = useActivateScenario(endpointId);
  const { mutate: deactivateAll, isPending: deactivating } = useDeactivateAllScenarios(endpointId);
  const confirm = useConfirm();

  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [rulesOpenId, setRulesOpenId] = useState<string | null>(null);

  const activeScenario = scenarios.find((s) => s.isActive) ?? null;

  function handleCreate(data: ScenarioInput) {
    createScenario(data, { onSuccess: () => setShowCreate(false) });
  }

  if (isLoading) {
    return <ListSkeleton rows={2} rowClassName="h-12" />;
  }

  return (
    <div className="space-y-3">
      {/* Active state header */}
      <div className="bg-muted/50 flex min-h-11 items-center justify-between rounded-lg border px-3 py-1.5">
        <div className="text-sm">
          <span className="text-muted-foreground">Answering with: </span>
          {activeScenario ? (
            <span className="font-semibold text-primary">{activeScenario.name}</span>
          ) : (
            <span className="font-semibold text-foreground">the endpoint&apos;s own response</span>
          )}
        </div>
        {canWrite && activeScenario && (
          <Button variant="ghost" size="sm" onClick={() => deactivateAll()} disabled={deactivating}>
            {deactivating ? 'Clearing…' : 'Use default'}
          </Button>
        )}
      </div>

      {/* Scenarios list */}
      {scenarios.length === 0 ? (
        <div className="text-muted-foreground py-4 text-center text-sm">
          No scenarios yet. Add one to answer differently, for example with an error.
        </div>
      ) : (
        <div className="space-y-2">
          {scenarios.map((s) => (
            <div key={s.id}>
              <div
                className={`bg-card border rounded-lg px-3 py-2.5 flex flex-wrap items-center gap-x-1 gap-y-2 ${
                  editingId === s.id || rulesOpenId === s.id ? 'rounded-b-none border-b-0' : ''
                } ${s.isActive ? 'border-ring' : ''}`}
              >
                <div className="min-w-0 flex-1 basis-48">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-mono font-medium text-foreground">{s.name}</span>
                    {s.isActive && <Badge variant="primary">Active</Badge>}
                    {s.priority !== 0 && (
                      <span className="text-[10px] text-muted-foreground">
                        priority {s.priority}
                      </span>
                    )}
                  </div>
                  {s.description && (
                    <p className="text-xs text-muted-foreground mb-1.5 truncate">{s.description}</p>
                  )}
                  <OverrideChips s={s} />
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  aria-expanded={rulesOpenId === s.id}
                  aria-label={`${rulesOpenId === s.id ? 'Close rules' : 'Rules'} of ${s.name}`}
                  onClick={() => {
                    setShowCreate(false);
                    setEditingId(null);
                    setRulesOpenId((prev) => (prev === s.id ? null : s.id));
                  }}
                >
                  {rulesOpenId === s.id ? 'Close rules' : 'Rules'}
                </Button>

                {canWrite && (
                  <>
                    {!s.isActive && (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Activate ${s.name}`}
                        onClick={() => activateScenario(s.id)}
                        disabled={activating}
                      >
                        Activate
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-expanded={editingId === s.id}
                      aria-label={`${editingId === s.id ? 'Close' : 'Edit'} ${s.name}`}
                      onClick={() => {
                        setShowCreate(false);
                        setRulesOpenId(null);
                        setEditingId((prev) => (prev === s.id ? null : s.id));
                      }}
                    >
                      {editingId === s.id ? 'Close' : 'Edit'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${s.name}`}
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Delete scenario?',
                          description: `"${s.name}" will be permanently removed.`,
                          confirmText: 'Delete',
                          destructive: true,
                        });
                        if (ok) deleteScenario(s.id);
                      }}
                      className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      Delete
                    </Button>
                  </>
                )}
              </div>

              {editingId === s.id && canWrite && (
                <ScenarioEditWrapper
                  scenario={s}
                  endpointId={endpointId}
                  onClose={() => setEditingId(null)}
                />
              )}

              {rulesOpenId === s.id && (
                <div className="bg-card border border-t-0 rounded-b-lg px-4 py-3">
                  <RulesEditor scenarioId={s.id} canWrite={canWrite} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create form / button */}
      {canWrite && (
        <>
          {showCreate ? (
            <div className="bg-card border rounded-lg p-4">
              <h4 className="text-foreground mb-4 text-sm font-semibold">New scenario</h4>
              <ScenarioForm
                mode="create"
                onSubmit={handleCreate}
                onCancel={() => setShowCreate(false)}
                isPending={creating}
                error={createError as Error | null}
              />
            </div>
          ) : (
            <Button
              variant="outline"
              className="w-full border-dashed"
              onClick={() => {
                setEditingId(null);
                setShowCreate(true);
              }}
            >
              <Plus /> New scenario
            </Button>
          )}
        </>
      )}
    </div>
  );
}

// Small wrapper to scope the update mutation per scenario
function ScenarioEditWrapper({
  scenario,
  endpointId,
  onClose,
}: {
  scenario: Scenario;
  endpointId: string;
  onClose: () => void;
}) {
  const { mutate: updateScenario, isPending, error } = useUpdateScenario(scenario.id, endpointId);

  return (
    <div className="bg-card border border-t-0 rounded-b-lg px-4 py-3">
      <ScenarioForm
        mode="edit"
        initialValues={scenario}
        onSubmit={(data) => updateScenario(data, { onSuccess: onClose })}
        onCancel={onClose}
        isPending={isPending}
        error={error as Error | null}
      />
    </div>
  );
}
