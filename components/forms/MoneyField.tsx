'use client';
import * as React from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface MoneyFieldProps {
  value: number | string;
  onChange: (val: number) => void;
  currencySymbol?: string;
  placeholder?: string;
  className?: string;
}

export function MoneyField({
  value,
  onChange,
  currencySymbol = '£',
  placeholder = '0.00',
  className,
}: MoneyFieldProps) {
  const [editingText, setEditingText] = React.useState<string | null>(null);
  const displayValue =
    editingText !== null ? editingText : value !== '' && value !== undefined ? String(value) : '';

  return (
    <div className={cn('relative flex items-center', className)}>
      <span className="pointer-events-none absolute left-4 text-base font-bold text-muted-foreground">
        {currencySymbol}
      </span>
      <Input
        type="number"
        step="0.01"
        min="0"
        inputMode="decimal"
        value={displayValue}
        placeholder={placeholder}
        className="pl-8 tabular-nums"
        onFocus={() => setEditingText(displayValue)}
        onBlur={() => setEditingText(null)}
        onChange={(e) => {
          setEditingText(e.target.value);
          const num = parseFloat(e.target.value);
          onChange(Number.isNaN(num) ? 0 : Math.round(num * 100) / 100);
        }}
      />
    </div>
  );
}
