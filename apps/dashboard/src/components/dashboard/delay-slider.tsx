'use client';

import { FilterChips } from '@/components/ui/filter-chips';

const PRESETS = [0, 200, 500, 1000, 2000, 5000];

function label(ms: number) {
  if (ms === 0) return '0ms';
  if (ms < 1000) return `${ms}ms`;
  return `${ms / 1000}s`;
}

type DelaySliderProps = {
  /** What the delay is, for screen readers. */
  name: string;
  value: number;
  onChange: (ms: number) => void;
};

export function DelaySlider({ name, value, onChange }: DelaySliderProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <input
          type="range"
          aria-label={name}
          aria-valuetext={label(value)}
          min={0}
          max={5000}
          step={100}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="accent-primary focus-visible:ring-ring/50 h-1.5 min-w-0 flex-1 cursor-pointer rounded-full outline-hidden focus-visible:ring-3"
        />
        <span className="w-14 text-right text-sm font-mono font-medium text-foreground shrink-0">
          {label(value)}
        </span>
      </div>
      <FilterChips
        label={`${name}: quick choices`}
        options={PRESETS.map((ms) => ({ value: ms, label: label(ms) }))}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
