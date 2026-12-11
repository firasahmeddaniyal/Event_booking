import { Minus, Plus } from 'lucide-react';

interface StepperProps {
  value: number;
  min?: number;
  max: number;
  onChange: (next: number) => void;
  disabled?: boolean;
  label?: string;
}

export function Stepper({
  value,
  min = 1,
  max,
  onChange,
  disabled = false,
  label = 'Tickets',
}: StepperProps) {
  const canDecrement = !disabled && value > min;
  const canIncrement = !disabled && value < max;

  return (
    <div
      role="group"
      aria-label={`${label} quantity selector`}
      className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-subtle p-1"
    >
      <button
        type="button"
        onClick={() => canDecrement && onChange(value - 1)}
        disabled={!canDecrement}
        aria-label={`Decrease ${label.toLowerCase()}`}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink shadow-sm transition hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <span
        aria-live="polite"
        data-testid="stepper-value"
        className="min-w-[2.75rem] text-center text-base font-semibold tabular-nums text-ink"
      >
        {value}
      </span>
      <button
        type="button"
        onClick={() => canIncrement && onChange(value + 1)}
        disabled={!canIncrement}
        aria-label={`Increase ${label.toLowerCase()}`}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink shadow-sm transition hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
