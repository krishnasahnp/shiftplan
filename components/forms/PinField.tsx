'use client';
import * as React from 'react';
import { Eye, EyeOff, Delete } from 'lucide-react';
import { motion } from 'motion/react';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { cn } from '@/lib/utils';

interface PinFieldProps {
  value: string;
  onChange: (val: string) => void;
  onComplete?: (val: string) => void;
  showKeypad?: boolean;
  error?: string;
  disabled?: boolean;
  shakeKey?: number;
}

const KEYPAD_DIGITS: Array<{ digit: string; letters?: string }> = [
  { digit: '1' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
];

const KEY_CIRCLE_CLASS =
  'flex h-[72px] w-[72px] flex-col items-center justify-center rounded-full border border-border/50 bg-foreground/[0.07] text-foreground backdrop-blur-md transition-all duration-100 hover:bg-foreground/[0.12] active:scale-95 active:bg-foreground/[0.22] dark:border-white/[0.1] dark:bg-white/[0.14] dark:text-white dark:hover:bg-white/[0.2] dark:active:bg-white/[0.34] cursor-pointer disabled:opacity-40';

export function PinField({
  value,
  onChange,
  onComplete,
  showKeypad = false,
  error,
  disabled,
  shakeKey = 0,
}: PinFieldProps) {
  const [masked, setMasked] = React.useState(true);

  const handleDigit = (d: string) => {
    if (disabled || value.length >= 4) return;
    const next = value + d;
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(10);
    }
    onChange(next);
    if (next.length === 4 && onComplete) {
      onComplete(next);
    }
  };

  const handleBackspace = () => {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  return (
    <div className="space-y-4">
      <motion.div
        key={shakeKey}
        animate={shakeKey > 0 ? { x: [0, -8, 8, -6, 6, 0] } : undefined}
        transition={{ duration: 0.35 }}
        className="flex items-center justify-center gap-2"
      >
        <InputOTP
          maxLength={4}
          value={value}
          onChange={(v) => {
            const digits = v.replace(/\D/g, '').slice(0, 4);
            onChange(digits);
            if (digits.length === 4 && onComplete) onComplete(digits);
          }}
          disabled={disabled}
          inputMode={showKeypad ? 'none' : 'numeric'}
          autoComplete="off"
        >
          <InputOTPGroup>
            {[0, 1, 2, 3].map((i) => (
              <InputOTPSlot
                key={i}
                index={i}
                masked={masked}
                className={cn(error && 'border-danger ring-danger/20')}
              />
            ))}
          </InputOTPGroup>
        </InputOTP>

        <button
          type="button"
          onClick={() => setMasked((m) => !m)}
          className="flex h-11 w-11 items-center justify-center rounded-2xl text-muted-foreground hover:bg-muted cursor-pointer"
          aria-label={masked ? 'Show PIN' : 'Hide PIN'}
        >
          {masked ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
        </button>
      </motion.div>

      {error ? (
        <p className="text-center text-xs font-semibold text-danger">{error}</p>
      ) : null}

      {showKeypad ? (
        <div className="mx-auto grid w-fit grid-cols-3 gap-x-5 gap-y-3.5 pt-2 select-none">
          {KEYPAD_DIGITS.map(({ digit, letters }) => (
            <button
              key={digit}
              type="button"
              disabled={disabled}
              aria-label={digit}
              onClick={() => handleDigit(digit)}
              className={KEY_CIRCLE_CLASS}
            >
              <span className="text-[28px] font-normal leading-none tracking-tight tabular-nums">
                {digit}
              </span>
              {letters ? (
                <span className="mt-1 text-[9px] font-bold leading-none tracking-[0.18em] text-muted-foreground dark:text-white/65">
                  {letters}
                </span>
              ) : (
                <span className="mt-1 h-[9px]" aria-hidden="true" />
              )}
            </button>
          ))}
          <div aria-hidden="true" />
          <button
            type="button"
            disabled={disabled}
            aria-label="0"
            onClick={() => handleDigit('0')}
            className={KEY_CIRCLE_CLASS}
          >
            <span className="text-[28px] font-normal leading-none tracking-tight tabular-nums">
              0
            </span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={handleBackspace}
            className="flex h-[72px] w-[72px] items-center justify-center rounded-full text-foreground/80 transition-all duration-100 hover:bg-foreground/[0.06] active:scale-90 active:bg-foreground/[0.14] dark:text-white/85 dark:hover:bg-white/[0.08] dark:active:bg-white/[0.18] cursor-pointer disabled:opacity-40"
            aria-label="Backspace"
          >
            <Delete className="h-6 w-6" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
