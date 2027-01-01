'use client';

import { useState } from 'react';
import { useRules, useCreateRule, useDeleteRule } from '@/query/rules';
import type { RuleOperator, RuleSource, ScenarioRuleInput } from '@/types';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { X } from 'lucide-react';

type Props = {
  scenarioId: string;
  canWrite: boolean;
};

const SOURCE_OPTIONS: { value: RuleSource; label: string; hint: string }[] = [
  { value: 'header', label: 'Header', hint: 'e.g. Authorization' },
  { value: 'query', label: 'Query', hint: 'e.g. role' },
  { value: 'body', label: 'Body', hint: 'e.g. user.email' },
];

const OPERATOR_OPTIONS: { value: RuleOperator; label: string }[] = [
  { value: 'equals', label: 'equals' },
  { value: 'exists', label: 'exists' },
];

export function RulesEditor({ scenarioId, canWrite }: Props) {
  const { data: rules = [], isLoading } = useRules(scenarioId);
  const { mutate: createRule, isPending: creating } = useCreateRule(scenarioId);
  const { mutate: deleteRule } = useDeleteRule(scenarioId);

  const [source, setSource] = useState<RuleSource>('header');
  const [field, setField] = useState('');
  const [operator, setOperator] = useState<RuleOperator>('equals');
  const [value, setValue] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!field.trim()) {
      setLocalError('Enter the name of the field.');
      return;
    }
    if (operator === 'equals' && !value.trim()) {
      setLocalError('Enter the value to compare with.');
      return;
    }

    const payload: ScenarioRuleInput = {
      source,
      field: field.trim(),
      operator,
      value: operator === 'exists' ? null : value,
    };

    createRule(payload, {
      onSuccess: () => {
        setField('');
        setValue('');
      },
      onError: (err: unknown) => {
        setLocalError(err instanceof Error ? err.message : 'Failed to add rule');
      },
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-xs">
        The scenario answers a request when <span className="font-semibold">all</span> its rules
        match.
      </p>

      {isLoading ? (
        <ListSkeleton rows={2} rowClassName="h-9 rounded-lg" />
      ) : rules.length === 0 ? (
        <p className="text-muted-foreground py-2 text-center text-xs">
          No rules yet, so this scenario only answers when you activate it.
        </p>
      ) : (
        <ul aria-label="Rules" className="divide-y overflow-hidden rounded-lg border">
          {rules.map((r) => (
            <li key={r.id} className="flex items-center gap-2 py-1.5 pr-1.5 pl-3">
              {/* Reads as a sentence: header Authorization equals abc. */}
              <p className="text-foreground min-w-0 flex-1 py-1 font-mono text-xs wrap-anywhere">
                <span className="text-muted-foreground">{r.source}</span> {r.field}{' '}
                <span className="text-muted-foreground">{r.operator}</span>
                {r.operator === 'equals' && <> {r.value}</>}
              </p>
              {canWrite && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Delete the rule on ${r.source} ${r.field}`}
                  title="Delete rule"
                  onClick={() => deleteRule(r.id)}
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <X />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canWrite && (
        <form onSubmit={handleAdd} noValidate className="space-y-2">
          {localError && (
            <p role="alert" className="text-destructive text-xs">
              {localError}
            </p>
          )}
          <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[7.5rem_1fr_7.5rem_1fr_auto]">
            <Select
              aria-label="Where to look"
              value={source}
              onChange={(e) => setSource(e.target.value as RuleSource)}
            >
              {SOURCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
            <Input
              type="text"
              aria-label="Name of the field"
              value={field}
              onChange={(e) => setField(e.target.value)}
              placeholder={SOURCE_OPTIONS.find((o) => o.value === source)?.hint ?? ''}
              className="font-mono"
            />
            <Select
              aria-label="How to compare"
              value={operator}
              onChange={(e) => setOperator(e.target.value as RuleOperator)}
            >
              {OPERATOR_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
            <Input
              type="text"
              aria-label="Value to compare with"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={operator === 'exists'}
              placeholder={operator === 'exists' ? '(not used)' : 'value'}
              className="font-mono"
            />
            <Button type="submit" disabled={creating}>
              Add
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
