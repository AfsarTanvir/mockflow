'use client';

import dynamic from 'next/dynamic';
import { useMemo } from 'react';
import { useTheme } from '@/providers/ThemeProvider';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div
      className="flex items-center justify-center bg-muted/50 rounded-lg"
      style={{ height: 240 }}
    >
      <span className="text-xs text-muted-foreground">Loading editor…</span>
    </div>
  ),
});

type JsonEditorProps = {
  /** What is being edited, for screen readers. */
  name?: string;
  value: string;
  onChange: (value: string) => void;
  height?: number;
  readOnly?: boolean;
};

/** Nothing at all counts as valid: no body. */
export function isValidJson(str: string): boolean {
  if (!str.trim()) return true;
  try {
    JSON.parse(str);
    return true;
  } catch {
    return false;
  }
}

export function JsonEditor({
  name = 'JSON',
  value,
  onChange,
  height = 240,
  readOnly = false,
}: JsonEditorProps) {
  const { resolvedTheme } = useTheme();
  const valid = useMemo(() => isValidJson(value), [value]);

  return (
    <div>
      <div className="overflow-hidden rounded-lg border border-input">
        <MonacoEditor
          height={height}
          language="json"
          value={value}
          onChange={(v) => onChange(v ?? '')}
          theme={resolvedTheme === 'dark' ? 'vs-dark' : 'light'}
          options={{
            ariaLabel: name,
            minimap: { enabled: false },
            fontSize: 13,
            lineNumbers: 'on',
            wordWrap: 'on',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            readOnly,
            padding: { top: 8, bottom: 8 },
            overviewRulerLanes: 0,
            hideCursorInOverviewRuler: true,
            renderLineHighlight: 'none',
          }}
        />
      </div>
      <p
        role="status"
        className={`mt-1 text-xs font-medium ${valid ? 'text-success' : 'text-destructive'}`}
      >
        {valid ? 'Valid JSON' : 'Not valid JSON yet'}
      </p>
    </div>
  );
}
