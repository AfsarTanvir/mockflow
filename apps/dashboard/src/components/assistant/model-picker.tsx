'use client';

import { useAiModels, useUpdateAiConnection } from '@/query/ai';
import { cn } from '@/lib/utils';
import type { AiConnection, AiConnections } from '@/types/ai';
import { modelOptions, selectClass } from './provider-settings';

const ID_LENGTH = 36;
const valueOf = (id: string, model: string) => `${id}:${model}`;

/** Every model of every connected AI. Picking one also switches to its AI. */
export function ModelPicker({ data }: { data: AiConnections }) {
  const { mutate: update, isPending, variables } = useUpdateAiConnection();
  const active = data.connections.find((c) => c.isActive);
  const current = active ? valueOf(active.id, active.model) : '';
  // Show the choice at once instead of jumping back until it is saved.
  const value = isPending && variables?.model ? valueOf(variables.id, variables.model) : current;

  return (
    <select
      aria-label="AI model"
      className={cn(selectClass, 'ml-auto max-w-64 truncate')}
      value={value}
      disabled={isPending}
      onChange={(e) =>
        update({
          id: e.target.value.slice(0, ID_LENGTH),
          model: e.target.value.slice(ID_LENGTH + 1),
          isActive: true,
        })
      }
    >
      {data.connections.map((connection) => (
        <ModelGroup
          key={connection.id}
          connection={connection}
          label={data.providers.find((p) => p.id === connection.provider)?.label ?? ''}
        />
      ))}
    </select>
  );
}

function ModelGroup({ connection, label }: { connection: AiConnection; label: string }) {
  const { data: models, error } = useAiModels(connection.id);
  return (
    <optgroup label={error ? `${label} (couldn’t load its models)` : label}>
      {modelOptions(models, connection.model).map((model) => (
        <option key={model} value={valueOf(connection.id, model)}>
          {model}
        </option>
      ))}
    </optgroup>
  );
}
