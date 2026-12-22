'use client';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface NumberStepperProps {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}

export function NumberStepper({
  value,
  onChange,
  min = 0,
  max = 168,
  step = 0.5,
  unit = 'h',
}: NumberStepperProps) {
  return (
    <div className="flex h-14 items-center justify-between rounded-2xl border border-input bg-card px-2">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}
        aria-label="Decrease"
      >
        <Minus className="h-4 w-4" />
      </Button>
      <span className="text-base font-bold tabular-nums">
        {value} {unit}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onChange(Math.min(max, Math.round((value + step) * 100) / 100))}
        aria-label="Increase"
      >
        <Plus className="h-4 w-4" />
      </Button>
    </div>
  );
}
