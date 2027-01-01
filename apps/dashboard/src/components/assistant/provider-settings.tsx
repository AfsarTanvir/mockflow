'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useConfirm } from '@/providers/ConfirmProvider';
import {
  useAiModels,
  useDeleteAiConnection,
  useSaveAiConnection,
  useUpdateAiConnection,
} from '@/query/ai';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { AiConnection, AiConnections, AiProviderId } from '@/types/ai';

const KEY_PAGES: Record<AiProviderId, { url: string; hint: string }> = {
  anthropic: { url: 'https://platform.claude.com/settings/keys', hint: 'sk-ant-…' },
  openai: { url: 'https://platform.openai.com/api-keys', hint: 'sk-…' },
  gemini: { url: 'https://aistudio.google.com/apikey', hint: 'Your Gemini API key' },
  openrouter: { url: 'https://openrouter.ai/settings/keys', hint: 'sk-or-…' },
};

export const selectClass =
  'border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-8 min-w-0 rounded-lg border px-2 text-sm outline-none focus-visible:ring-3 disabled:opacity-50';

/** The models to offer, always with the chosen one, also while loading or when it is retired. */
export const modelOptions = (models: string[] | undefined, current: string) =>
  models?.includes(current) ? models : [current, ...(models ?? [])];

/** Connect a provider with an API key, and manage the connected ones. */
export function ProviderSettings({
  data,
  onConnected,
}: {
  data: AiConnections;
  onConnected?: () => void;
}) {
  const firstFree = data.providers.find((p) => !data.connections.some((c) => c.provider === p.id));
  const [provider, setProvider] = useState<AiProviderId>(firstFree?.id ?? 'anthropic');
  const [apiKey, setApiKey] = useState('');
  const { mutate: save, isPending, error, reset } = useSaveAiConnection();

  const label = (id: AiProviderId) => data.providers.find((p) => p.id === id)?.label ?? id;
  const existing = data.connections.some((c) => c.provider === provider);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    save(
      { provider, apiKey: apiKey.trim() },
      {
        onSuccess: () => {
          setApiKey('');
          onConnected?.();
        },
      }
    );
  }

  return (
    <div className="min-w-0 space-y-5">
      {data.connections.length > 0 && (
        <ul className="space-y-2">
          {data.connections.map((connection) => (
            <ConnectionRow
              key={connection.id}
              connection={connection}
              label={label(connection.provider)}
            />
          ))}
        </ul>
      )}

      <form onSubmit={submit} className="space-y-3">
        <fieldset>
          <legend className="text-foreground mb-2 text-sm font-medium">
            {data.connections.length > 0 ? 'Add or replace a key' : 'Choose your AI'}
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {data.providers.map((p) => (
              <label
                key={p.id}
                className={cn(
                  'has-focus-visible:ring-ring/50 flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2 text-sm transition-colors has-focus-visible:ring-3',
                  provider === p.id ? 'border-primary bg-primary/10 font-medium' : 'hover:bg-muted'
                )}
              >
                <input
                  type="radio"
                  name="ai-provider"
                  value={p.id}
                  checked={provider === p.id}
                  onChange={() => {
                    setProvider(p.id);
                    reset();
                  }}
                  className="sr-only"
                />
                {p.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="ai-key">{label(provider)} API key</Label>
            <a
              href={KEY_PAGES[provider].url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary text-xs hover:underline"
            >
              Get a key
            </a>
          </div>
          <Input
            id="ai-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            placeholder={KEY_PAGES[provider].hint}
            onChange={(e) => {
              setApiKey(e.target.value);
              if (error) reset();
            }}
            aria-invalid={!!error}
          />
        </div>
        {error && <Alert variant="destructive">{error.message}</Alert>}
        <p className="text-muted-foreground text-xs">
          Stored encrypted and never shown again. Your messages, and the MockFlow data needed to
          answer them, go to {label(provider)} and are billed to your account there.
        </p>
        <Button type="submit" disabled={isPending || apiKey.trim().length < 8} className="w-full">
          {isPending ? 'Checking the key…' : existing ? 'Replace key' : 'Connect'}
        </Button>
      </form>
    </div>
  );
}

function ConnectionRow({ connection, label }: { connection: AiConnection; label: string }) {
  const confirm = useConfirm();
  const { data: models, error } = useAiModels(connection.id);
  const { mutate: update, isPending } = useUpdateAiConnection();
  const { mutate: remove, isPending: removing } = useDeleteAiConnection();

  async function disconnect() {
    const ok = await confirm({
      title: `Disconnect ${label}?`,
      description: 'The key is deleted from MockFlow. Your chats stay.',
      confirmText: 'Disconnect',
      destructive: true,
    });
    if (ok) remove(connection.id);
  }

  return (
    <li className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-muted-foreground font-mono text-xs">••••{connection.keyHint}</span>
        <span className="ml-auto flex items-center gap-1">
          {connection.isActive ? (
            <Badge variant="success">In use</Badge>
          ) : (
            <Button
              size="xs"
              variant="outline"
              disabled={isPending}
              onClick={() => update({ id: connection.id, isActive: true })}
            >
              Use
            </Button>
          )}
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Disconnect ${label}`}
            disabled={removing}
            onClick={disconnect}
          >
            <Trash2 />
          </Button>
        </span>
      </div>
      <select
        aria-label={`${label} model`}
        className={cn(selectClass, 'w-full')}
        value={connection.model}
        disabled={isPending || !models}
        onChange={(e) => update({ id: connection.id, model: e.target.value })}
      >
        {modelOptions(models, connection.model).map((model) => (
          <option key={model} value={model}>
            {model}
          </option>
        ))}
      </select>
      {error && <p className="text-destructive text-xs">{error.message}</p>}
    </li>
  );
}
