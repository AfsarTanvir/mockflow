'use client';

import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { previewOpenApi, applyOpenApi, previewPostman, applyPostman } from '@/services/import';
import type { PreviewResult } from '@/services/import';
import { QueryKey } from '@/types/query-key.enum';
import type { HttpMethod } from '@/types';
import { SettingsSection } from '@/components/layout/page';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { MethodBadge } from './method-badge';

type ImportFormat = 'openapi' | 'postman';

interface Props {
  projectId: string;
}

const FORMATS: { value: ImportFormat; label: string }[] = [
  { value: 'openapi', label: 'OpenAPI 3.0' },
  { value: 'postman', label: 'Postman v2.1' },
];

export function ImportPanel({ projectId }: Props) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [format, setFormat] = useState<ImportFormat>('openapi');
  const [file, setFile] = useState<File | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, 'skip' | 'overwrite'>>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function reset() {
    setFile(null);
    setPreview(null);
    setResolutions({});
    setError(null);
    setSuccess(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleFormatChange(f: ImportFormat) {
    setFormat(f);
    reset();
  }

  async function handlePreview() {
    if (!file) return;
    setPreviewing(true);
    setError(null);
    setPreview(null);
    setSuccess(null);
    try {
      const result =
        format === 'openapi'
          ? await previewOpenApi(projectId, file)
          : await previewPostman(projectId, file);
      setPreview(result);
      const defaultResolutions: Record<string, 'skip' | 'overwrite'> = {};
      for (const c of result.conflicts) {
        defaultResolutions[`${c.method} ${c.path}`] = 'skip';
      }
      setResolutions(defaultResolutions);
    } catch (e: unknown) {
      setError(
        e instanceof Error ? e.message : 'Failed to parse the file. Please check the format.'
      );
    } finally {
      setPreviewing(false);
    }
  }

  async function handleApply() {
    if (!preview) return;
    setApplying(true);
    setError(null);
    try {
      const result =
        format === 'openapi'
          ? await applyOpenApi(projectId, preview.endpoints, resolutions)
          : await applyPostman(projectId, preview.endpoints, resolutions);
      setSuccess(
        `Imported successfully — created ${result.created}, overwrote ${result.overwritten}, skipped ${result.skipped}.`
      );
      queryClient.invalidateQueries({ queryKey: [QueryKey.ENDPOINTS, projectId] });
      setPreview(null);
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Import failed. Please try again.');
    } finally {
      setApplying(false);
    }
  }

  const newCount = preview ? preview.endpoints.length - preview.conflicts.length : 0;

  return (
    <SettingsSection
      title="Import"
      description="Bring in endpoints from an OpenAPI 3.0 or Postman v2.1 JSON file. You see what will change before anything is saved."
    >
      <div className="space-y-4">
        <div
          className="bg-muted inline-flex gap-1 rounded-lg p-1"
          role="group"
          aria-label="File format"
        >
          {FORMATS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={format === f.value}
              onClick={() => handleFormatChange(f.value)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                format === f.value
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            aria-label="JSON file"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
              setError(null);
              setSuccess(null);
            }}
            className="text-muted-foreground file:border-border file:bg-card file:text-foreground hover:file:bg-muted min-w-0 flex-1 rounded-lg border border-dashed p-2 text-xs file:mr-3 file:cursor-pointer file:rounded-md file:border file:px-3 file:py-1.5 file:text-xs file:font-medium"
          />
          <Button type="button" disabled={!file || previewing} onClick={handlePreview}>
            {previewing ? 'Reading…' : 'Preview'}
          </Button>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}
        {success && <Alert variant="success">{success}</Alert>}

        {/* Preview results */}
        {preview && (
          <div className="space-y-3 border-t pt-4">
            {/* Summary */}
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span>
                <span className="font-semibold text-foreground">{newCount}</span> to create
              </span>
              <span>
                <span className="font-semibold text-foreground">{preview.conflicts.length}</span>{' '}
                conflict{preview.conflicts.length !== 1 ? 's' : ''} found
              </span>
            </div>

            {/* Warnings */}
            {preview.warnings.length > 0 && (
              <div className="bg-warning/10 border border-warning/30 rounded-lg px-3 py-2 space-y-1">
                {preview.warnings.map((w, i) => (
                  <p key={i} className="text-xs text-warning">
                    {w}
                  </p>
                ))}
              </div>
            )}

            {/* Conflicts table */}
            {preview.conflicts.length > 0 && (
              <div className="border rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-muted border-b">
                  <p className="text-xs font-medium text-muted-foreground">
                    Choose how to handle each conflict
                  </p>
                </div>
                <div className="divide-y">
                  {preview.conflicts.map((c) => {
                    const key = `${c.method} ${c.path}`;
                    return (
                      <div key={key} className="flex items-center gap-3 px-3 py-2.5">
                        <MethodBadge method={c.method as HttpMethod} />
                        <span className="flex-1 text-xs font-mono text-foreground truncate">
                          {c.path}
                        </span>
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                          <input
                            type="radio"
                            name={key}
                            value="skip"
                            checked={resolutions[key] === 'skip'}
                            onChange={() => setResolutions((r) => ({ ...r, [key]: 'skip' }))}
                            className="accent-primary"
                          />
                          Skip
                        </label>
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                          <input
                            type="radio"
                            name={key}
                            value="overwrite"
                            checked={resolutions[key] === 'overwrite'}
                            onChange={() => setResolutions((r) => ({ ...r, [key]: 'overwrite' }))}
                            className="accent-primary"
                          />
                          Overwrite
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2 pt-1">
              <Button type="button" variant="outline" onClick={reset}>
                Cancel
              </Button>
              <Button type="button" disabled={applying} onClick={handleApply}>
                {applying ? 'Importing…' : `Import ${preview.endpoints.length} endpoints`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </SettingsSection>
  );
}
