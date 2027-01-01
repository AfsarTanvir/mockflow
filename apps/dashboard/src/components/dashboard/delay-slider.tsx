'use client';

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
      <div role="group" aria-label={`${name}: quick choices`} className="flex flex-wrap gap-1.5">
        {PRESETS.map((ms) => (
          <button
            key={ms}
            type="button"
            aria-pressed={value === ms}
            onClick={() => onChange(ms)}
            className="text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-foreground focus-visible:ring-ring/50 rounded-full border px-2.5 py-0.5 text-xs font-medium outline-hidden transition-colors focus-visible:ring-3"
          >
            {label(ms)}
          </button>
        ))}
      </div>
    </div>
  );
}
