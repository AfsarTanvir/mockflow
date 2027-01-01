'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { SettingsSection } from '@/components/layout/page';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  exportOpenApiRaw,
  exportOpenApiEvaluated,
  exportPostmanRaw,
  exportPostmanEvaluated,
} from '@/services/export';

interface Props {
  projectId: string;
}

type ExportKey = 'openapi-raw' | 'openapi-eval' | 'postman-raw' | 'postman-eval';

export function ExportPanel({ projectId }: Props) {
  const [loading, setLoading] = useState<ExportKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function trigger(key: ExportKey, fn: () => Promise<void>) {
    setLoading(key);
    setError(null);
    try {
      await fn();
    } catch {
      setError('Download failed. Please try again.');
    } finally {
      setLoading(null);
    }
  }

  const rows: {
    label: string;
    rawKey: ExportKey;
    evalKey: ExportKey;
    rawFn: () => Promise<void>;
    evalFn: () => Promise<void>;
  }[] = [
    {
      label: 'OpenAPI 3.0',
      rawKey: 'openapi-raw',
      evalKey: 'openapi-eval',
      rawFn: () => exportOpenApiRaw(projectId),
      evalFn: () => exportOpenApiEvaluated(projectId),
    },
    {
      label: 'Postman v2.1',
      rawKey: 'postman-raw',
      evalKey: 'postman-eval',
      rawFn: () => exportPostmanRaw(projectId),
      evalFn: () => exportPostmanEvaluated(projectId),
    },
  ];

  return (
    <SettingsSection
      title="Export"
      description="Download the project as a standard file. Raw keeps the faker templates, Evaluated replaces them with sample values."
    >
      <div className="divide-y">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
          >
            <span className="text-foreground text-sm font-medium">{row.label}</span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading !== null}
                onClick={() => trigger(row.rawKey, row.rawFn)}
              >
                <Download /> {loading === row.rawKey ? 'Downloading…' : 'Raw'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading !== null}
                onClick={() => trigger(row.evalKey, row.evalFn)}
              >
                <Download /> {loading === row.evalKey ? 'Downloading…' : 'Evaluated'}
              </Button>
            </div>
          </div>
        ))}
      </div>
      {error && (
        <Alert variant="destructive" className="mt-4">
          {error}
        </Alert>
      )}
    </SettingsSection>
  );
}
