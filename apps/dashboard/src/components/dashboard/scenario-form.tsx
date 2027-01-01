'use client';

import { useId, useState } from 'react';
import { isValidJson, JsonEditor } from './json-editor';
import { HeadersEditor } from './headers-editor';
import { DelaySlider } from './delay-slider';
import type { Scenario, ScenarioInput } from '@/types';
import { cn } from '@/lib/utils';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const STATUS_OPTIONS = [200, 201, 204, 400, 401, 403, 404, 409, 422, 429, 500, 503];

type Props = {
  mode: 'create' | 'edit';
  initialValues?: Scenario;
  onSubmit: (data: ScenarioInput) => void;
  onCancel: () => void;
  isPending: boolean;
  error?: Error | null;
};

function toJsonString(body: Record<string, unknown> | null | undefined): string {
  if (body == null) return '{\n  \n}';
  try {
    return JSON.stringify(body, null, 2);
  } catch {
    return '{\n  \n}';
  }
}

function parseJson(str: string): Record<string, unknown> | null {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

export function ScenarioForm({ mode, initialValues, onSubmit, onCancel, isPending, error }: Props) {
  const [name, setName] = useState(initialValues?.name ?? '');
  const [description, setDescription] = useState(initialValues?.description ?? '');
  const [priority, setPriority] = useState<number>(initialValues?.priority ?? 0);

  // Each overridable field has an enabled toggle — disabled = inherit (null)
  const [overrideStatus, setOverrideStatus] = useState(initialValues?.statusCode != null);
  const [statusCode, setStatusCode] = useState<number>(initialValues?.statusCode ?? 200);

  const [overrideBody, setOverrideBody] = useState(initialValues?.responseBody != null);
  const [responseBodyText, setResponseBodyText] = useState(
    toJsonString(initialValues?.responseBody)
  );

  const [overrideHeaders, setOverrideHeaders] = useState(initialValues?.responseHeaders != null);
  const [responseHeaders, setResponseHeaders] = useState<Record<string, string>>(
    initialValues?.responseHeaders ?? {}
  );

  const [overrideDelay, setOverrideDelay] = useState(initialValues?.delayMs != null);
  const [delayMs, setDelayMs] = useState<number>(initialValues?.delayMs ?? 0);
  const [randomize, setRandomize] = useState(initialValues?.delayMaxMs != null);
  const [delayMaxMs, setDelayMaxMs] = useState<number>(initialValues?.delayMaxMs ?? 200);

  const id = useId();
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (!name.trim()) {
      setLocalError('Name is required');
      return;
    }
    const hasOverride = overrideStatus || overrideBody || overrideHeaders || overrideDelay;
    if (!hasOverride) {
      setLocalError('Scenario must override at least one field');
      return;
    }
    if (overrideDelay && randomize && delayMaxMs < delayMs) {
      setLocalError('Max delay must be >= min delay');
      return;
    }

    const payload: ScenarioInput = {
      name: name.trim(),
      description: description.trim() || null,
      statusCode: overrideStatus ? statusCode : null,
      responseBody: overrideBody ? parseJson(responseBodyText) : null,
      responseHeaders: overrideHeaders ? responseHeaders : null,
      delayMs: overrideDelay ? delayMs : null,
      delayMaxMs: overrideDelay && randomize ? delayMaxMs : null,
      priority,
    };

    onSubmit(payload);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {(error || localError) && <Alert variant="destructive">{localError ?? error?.message}</Alert>}

      {/* Name + Priority */}
      <div className="flex gap-3">
        <Field label="Name" htmlFor={`${id}-name`} className="min-w-0 flex-1">
          <Input
            id={`${id}-name`}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="e.g. not-found, rate-limited"
          />
        </Field>
        <Field label="Priority" htmlFor={`${id}-priority`} className="w-28">
          <Input
            id={`${id}-priority`}
            type="number"
            value={priority}
            onChange={(e) => setPriority(Number(e.target.value))}
            min={0}
          />
        </Field>
      </div>

      {/* Description */}
      <Field label="Description (optional)" htmlFor={`${id}-description`}>
        <Input
          id={`${id}-description`}
          type="text"
          value={description ?? ''}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          placeholder="When does this scenario apply?"
        />
      </Field>

      <div className="border-t pt-4 space-y-4">
        <p className="text-xs text-muted-foreground">
          Tick what should differ; fields you leave unticked come from the endpoint.
        </p>

        {/* Status code */}
        <div>
          <CheckboxField
            label="Override status code"
            className="mb-2 font-medium"
            checked={overrideStatus}
            onChange={(e) => setOverrideStatus(e.target.checked)}
          />
          {overrideStatus && (
            <Select
              aria-label="Status code"
              value={statusCode}
              onChange={(e) => setStatusCode(Number(e.target.value))}
              className="ml-6 w-32"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          )}
        </div>

        {/* Response body */}
        <div>
          <CheckboxField
            label="Override response body"
            className="mb-2 font-medium"
            checked={overrideBody}
            onChange={(e) => setOverrideBody(e.target.checked)}
          />
          {overrideBody && (
            <div className="ml-6">
              <JsonEditor
                name="Response body"
                value={responseBodyText}
                onChange={setResponseBodyText}
              />
            </div>
          )}
        </div>

        {/* Response headers */}
        <div>
          <CheckboxField
            label="Override response headers"
            className="mb-2 font-medium"
            checked={overrideHeaders}
            onChange={(e) => setOverrideHeaders(e.target.checked)}
          />
          {overrideHeaders && (
            <div className="ml-6">
              <HeadersEditor value={responseHeaders} onChange={setResponseHeaders} />
            </div>
          )}
        </div>

        {/* Delay */}
        <div>
          <CheckboxField
            label="Override delay"
            className="mb-2 font-medium"
            checked={overrideDelay}
            onChange={(e) => setOverrideDelay(e.target.checked)}
          />
          {overrideDelay && (
            <div className="ml-6 space-y-3">
              <DelaySlider
                name={randomize ? 'Min delay' : 'Delay'}
                value={delayMs}
                onChange={setDelayMs}
              />

              <CheckboxField
                label="Randomize between min and max"
                className="text-muted-foreground"
                checked={randomize}
                onChange={(e) => setRandomize(e.target.checked)}
              />

              {randomize && (
                <div>
                  <p className="text-foreground mb-3 text-sm leading-none font-medium">Max delay</p>
                  <DelaySlider name="Max delay" value={delayMaxMs} onChange={setDelayMaxMs} />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2 pt-2 border-t">
        <Button variant="outline" type="button" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isPending || (overrideBody && !isValidJson(responseBodyText))}
        >
          {isPending
            ? mode === 'create'
              ? 'Creating…'
              : 'Saving…'
            : mode === 'create'
              ? 'Create scenario'
              : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
