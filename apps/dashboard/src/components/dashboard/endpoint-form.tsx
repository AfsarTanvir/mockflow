'use client';

import { useId, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { createEndpointSchema, type CreateEndpointInput } from '@/schema/endpoints';
import type { Endpoint } from '@/types';
import { isValidJson, JsonEditor } from './json-editor';
import { HeadersEditor } from './headers-editor';
import { DelaySlider } from './delay-slider';
import { EndpointExamples, type EndpointExample } from './endpoint-examples';
import { cn } from '@/lib/utils';
import { useConfirm } from '@/providers/ConfirmProvider';

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
const STATUS_OPTIONS = [200, 201, 204, 400, 401, 403, 404, 409, 422, 500];

export type EndpointFormPayload = CreateEndpointInput & {
  responseBody: Record<string, unknown> | null;
  responseHeaders: Record<string, string>;
};

type EndpointFormProps = {
  mode: 'create' | 'edit';
  initialValues?: Endpoint;
  onSubmit: (data: EndpointFormPayload) => void;
  onCancel: () => void;
  isPending: boolean;
  error?: Error | null;
};

function toJsonString(body: Record<string, unknown> | null): string {
  if (body == null) return '';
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

export function EndpointForm({
  mode,
  initialValues,
  onSubmit,
  onCancel,
  isPending,
  error,
}: EndpointFormProps) {
  const [responseBodyText, setResponseBodyText] = useState(
    // A new endpoint starts with an object to fill in; one saved without a body stays without.
    initialValues ? toJsonString(initialValues.responseBody ?? null) : '{\n  \n}'
  );
  const [responseHeaders, setResponseHeaders] = useState<Record<string, string>>(
    initialValues?.responseHeaders ?? {}
  );
  const [showHeaders, setShowHeaders] = useState(
    Object.keys(initialValues?.responseHeaders ?? {}).length > 0
  );
  const [randomize, setRandomize] = useState(initialValues?.delayMaxMs != null);
  const [delayMaxMs, setDelayMaxMs] = useState<number>(
    initialValues?.delayMaxMs ?? (initialValues?.delayMs ?? 0) + 200
  );
  const id = useId();
  const confirm = useConfirm();
  // The last text an example put there: replacing that loses nothing.
  const [exampleText, setExampleText] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showExamples, setShowExamples] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createEndpointSchema),
    defaultValues: {
      method: initialValues?.method ?? 'GET',
      path: initialValues?.path ?? '',
      statusCode: initialValues?.statusCode ?? 200,
      delayMs: initialValues?.delayMs ?? 0,
      isActive: initialValues?.isActive ?? true,
    },
  });

  async function applyExample(ex: EndpointExample) {
    const hasOwnBody =
      responseBodyText !== exampleText && !['', '{}'].includes(responseBodyText.replace(/\s/g, ''));
    if (
      hasOwnBody &&
      !(await confirm({
        title: 'Replace what you have?',
        description: `“${ex.title}” fills in the method, path, status and response body. What is there now is lost.`,
        confirmText: 'Replace',
        destructive: true,
      }))
    ) {
      return;
    }
    setValue('method', ex.method, { shouldDirty: true });
    setValue('path', ex.path, { shouldDirty: true, shouldValidate: true });
    setValue('statusCode', ex.statusCode, { shouldDirty: true });
    const text = JSON.stringify(ex.body, null, 2);
    setResponseBodyText(text);
    setExampleText(text);
  }

  function handleFormSubmit(data: CreateEndpointInput) {
    setLocalError(null);
    const finalDelayMaxMs = randomize ? delayMaxMs : null;
    if (finalDelayMaxMs != null && finalDelayMaxMs < (data.delayMs ?? 0)) {
      setLocalError('Max delay must be >= min delay');
      return;
    }
    onSubmit({
      ...data,
      delayMaxMs: finalDelayMaxMs,
      responseBody: parseJson(responseBodyText),
      responseHeaders,
    });
  }

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} noValidate className="space-y-5">
      {(error || localError) && <Alert variant="destructive">{localError ?? error?.message}</Alert>}

      {/* Row 1: Method + Path + Status */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[8rem_1fr_7rem]">
        <Field label="Method" htmlFor={`${id}-method`}>
          <Select id={`${id}-method`} className="w-full" {...register('method')}>
            {HTTP_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Path"
          htmlFor={`${id}-path`}
          error={errors.path?.message}
          className="order-first col-span-2 sm:order-none sm:col-span-1"
        >
          <Input
            id={`${id}-path`}
            type="text"
            {...register('path')}
            aria-invalid={!!errors.path}
            className="font-mono"
            placeholder="/users/:id"
          />
        </Field>

        <Field label="Status" htmlFor={`${id}-status`}>
          <Select id={`${id}-status`} className="w-full" {...register('statusCode')}>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {/* Row 2: Delay Slider */}
      <div>
        <p className="text-foreground mb-3 text-sm leading-none font-medium">
          {randomize ? 'Min delay' : 'Delay'}
        </p>
        <Controller
          control={control}
          name="delayMs"
          render={({ field }) => (
            <DelaySlider
              name={randomize ? 'Min delay' : 'Delay'}
              value={Number(field.value ?? 0)}
              onChange={field.onChange}
            />
          )}
        />

        <CheckboxField
          label="Randomize between min and max"
          className="text-muted-foreground mt-3"
          checked={randomize}
          onChange={(e) => setRandomize(e.target.checked)}
        />

        {randomize && (
          <div className="mt-3">
            <p className="text-foreground mb-3 text-sm leading-none font-medium">Max delay</p>
            <DelaySlider name="Max delay" value={delayMaxMs} onChange={setDelayMaxMs} />
          </div>
        )}
      </div>

      {/* Row 3: Response Body */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-foreground text-sm leading-none font-medium">Response body</p>
          <Button
            type="button"
            aria-expanded={showExamples}
            onClick={() => setShowExamples((v) => !v)}
            variant="link"
            size="sm"
            className="h-auto px-0"
          >
            {showExamples ? 'Hide examples' : 'Examples & faker variables'}
            <ChevronDown
              className={cn('h-3.5 w-3.5 transition-transform', showExamples && 'rotate-180')}
            />
          </Button>
        </div>
        {showExamples && (
          <div className="mb-3">
            <EndpointExamples onUse={applyExample} />
          </div>
        )}
        <JsonEditor name="Response body" value={responseBodyText} onChange={setResponseBodyText} />
      </div>

      {/* Row 4: Headers (collapsible) */}
      <div>
        <Button
          type="button"
          aria-expanded={showHeaders}
          onClick={() => setShowHeaders((v) => !v)}
          variant="ghost"
          className="-ml-3.5"
        >
          <ChevronDown
            className={cn('h-3.5 w-3.5 transition-transform', showHeaders && 'rotate-180')}
          />
          Response headers
          {Object.keys(responseHeaders).length > 0 && (
            <span className="ml-1 bg-primary/10 text-primary text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
              {Object.keys(responseHeaders).length}
            </span>
          )}
        </Button>

        {showHeaders && (
          <div className="mt-3">
            <HeadersEditor value={responseHeaders} onChange={setResponseHeaders} />
          </div>
        )}
      </div>

      {/* Row 5: Active toggle + Actions */}
      <div className="flex items-center justify-between border-t pt-5">
        <CheckboxField label="Answer requests" {...register('isActive')} />

        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={isPending || !isValidJson(responseBodyText)}>
            {isPending
              ? mode === 'create'
                ? 'Creating…'
                : 'Saving…'
              : mode === 'create'
                ? 'Create endpoint'
                : 'Save changes'}
          </Button>
        </div>
      </div>
    </form>
  );
}
