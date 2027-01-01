'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Row = { id: string; key: string; value: string };

function makeId() {
  return Math.random().toString(36).slice(2, 9);
}

function recordToRows(record: Record<string, string>): Row[] {
  const entries = Object.entries(record);
  if (entries.length === 0) return [];
  return entries.map(([key, value]) => ({ id: makeId(), key, value }));
}

function rowsToRecord(rows: Row[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of rows) {
    if (row.key.trim()) out[row.key.trim()] = row.value;
  }
  return out;
}

type HeadersEditorProps = {
  value: Record<string, string>;
  onChange: (headers: Record<string, string>) => void;
};

export function HeadersEditor({ value, onChange }: HeadersEditorProps) {
  // Seeded once from `value`; internal state owns the rows after that.
  const [rows, setRows] = useState<Row[]>(() => recordToRows(value));

  function update(next: Row[]) {
    setRows(next);
    onChange(rowsToRecord(next));
  }

  function addRow() {
    update([...rows, { id: makeId(), key: '', value: '' }]);
  }

  function removeRow(id: string) {
    update(rows.filter((r) => r.id !== id));
  }

  function setKey(id: string, key: string) {
    update(rows.map((r) => (r.id === id ? { ...r, key } : r)));
  }

  function setValue(id: string, value: string) {
    update(rows.map((r) => (r.id === id ? { ...r, value } : r)));
  }

  return (
    <div className="space-y-2">
      {rows.length === 0 ? (
        <p className="text-muted-foreground py-1 text-sm">No headers yet</p>
      ) : (
        rows.map((row) => (
          <div key={row.id} className="flex gap-2 items-center">
            <Input
              type="text"
              value={row.key}
              onChange={(e) => setKey(row.id, e.target.value)}
              placeholder="Header name"
              aria-label="Header name"
              className="w-2/5 font-mono sm:w-52"
            />
            <Input
              type="text"
              value={row.value}
              onChange={(e) => setValue(row.id, e.target.value)}
              placeholder="Value"
              aria-label="Header value"
              className="flex-1 font-mono"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Remove header"
              onClick={() => removeRow(row.id)}
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <X />
            </Button>
          </div>
        ))
      )}
      <Button type="button" variant="outline" size="sm" onClick={addRow}>
        <Plus /> Add header
      </Button>
    </div>
  );
}
