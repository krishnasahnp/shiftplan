'use client';
import * as React from 'react';
import { format, addDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subWeeks, subMonths } from 'date-fns';
import { Calendar as CalendarIcon } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { Calendar } from '@/components/ui/calendar';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerFooter } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface DateFieldProps {
  value?: Date;
  onChange: (date: Date) => void;
  placeholder?: string;
}

export function DateField({ value, onChange, placeholder = 'Pick date' }: DateFieldProps) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-14 w-full items-center justify-between rounded-2xl border border-input bg-card px-4 text-left text-base font-medium cursor-pointer"
      >
        <span className={cn(!value && 'text-muted-foreground')}>
          {value ? format(value, 'EEE, d MMM yyyy') : placeholder}
        </span>
        <CalendarIcon className="h-5 w-5 text-muted-foreground" />
      </button>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="h-auto max-h-[52dvh]">
          <DrawerHeader>
            <DrawerTitle>Select Date</DrawerTitle>
          </DrawerHeader>
          <div className="mb-3 flex flex-wrap gap-2">
            {[
              { label: 'Today', d: new Date() },
              { label: 'Tomorrow', d: addDays(new Date(), 1) },
              { label: 'Next Mon', d: addDays(startOfWeek(new Date(), { weekStartsOn: 1 }), 7) },
            ].map((chip) => (
              <Button
                key={chip.label}
                type="button"
                variant="soft"
                size="sm"
                onClick={() => {
                  onChange(chip.d);
                  setOpen(false);
                }}
              >
                {chip.label}
              </Button>
            ))}
          </div>
          <div className="flex justify-center">
            <Calendar
              mode="single"
              selected={value}
              onSelect={(d) => {
                if (d) {
                  onChange(d);
                  setOpen(false);
                }
              }}
            />
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

interface DateRangeFieldProps {
  value?: DateRange;
  onChange: (range: DateRange) => void;
}

export function DateRangeField({ value, onChange }: DateRangeFieldProps) {
  const [open, setOpen] = React.useState(false);

  const label =
    value?.from && value?.to
      ? `${format(value.from, 'd MMM')} – ${format(value.to, 'd MMM yyyy')}`
      : 'Select date range';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-14 w-full items-center justify-between rounded-2xl border border-input bg-card px-4 text-left text-base font-medium cursor-pointer"
      >
        <span>{label}</span>
        <CalendarIcon className="h-5 w-5 text-muted-foreground" />
      </button>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="h-auto max-h-[52dvh]">
          <DrawerHeader>
            <DrawerTitle>Select Period</DrawerTitle>
          </DrawerHeader>
          <div className="mb-3 flex flex-wrap gap-2">
            {[
              { label: 'This week', range: { from: startOfWeek(new Date(), { weekStartsOn: 1 }), to: endOfWeek(new Date(), { weekStartsOn: 1 }) } },
              { label: 'Last week', range: { from: startOfWeek(subWeeks(new Date(), 1), { weekStartsOn: 1 }), to: endOfWeek(subWeeks(new Date(), 1), { weekStartsOn: 1 }) } },
              { label: 'This month', range: { from: startOfMonth(new Date()), to: endOfMonth(new Date()) } },
              { label: 'Last month', range: { from: startOfMonth(subMonths(new Date(), 1)), to: endOfMonth(subMonths(new Date(), 1)) } },
            ].map((p) => (
              <Button
                key={p.label}
                type="button"
                variant="soft"
                size="sm"
                onClick={() => {
                  onChange(p.range);
                  setOpen(false);
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>
          <div className="flex justify-center">
            <Calendar
              mode="range"
              selected={value}
              onSelect={(r) => {
                if (r) onChange(r);
              }}
            />
          </div>
          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={() => setOpen(false)}>
              Apply range
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
