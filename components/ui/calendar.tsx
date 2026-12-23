'use client';
import * as React from 'react';
import { DayPicker } from 'react-day-picker';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('p-2', className)}
      classNames={{
        months: 'relative flex flex-col space-y-3',
        month: 'space-y-3',
        month_caption: 'flex h-9 justify-center items-center',
        caption_label: 'text-base font-bold',
        nav: 'pointer-events-none absolute inset-x-0 top-2 z-10 mx-auto flex w-[240px] items-center justify-between',
        button_previous:
          'pointer-events-auto h-8 w-8 bg-muted rounded-full flex items-center justify-center hover:bg-primary-soft hover:text-primary active:scale-95 cursor-pointer',
        button_next:
          'pointer-events-auto h-8 w-8 bg-muted rounded-full flex items-center justify-center hover:bg-primary-soft hover:text-primary active:scale-95 cursor-pointer',
        month_grid: 'w-full border-collapse space-y-1',
        weekdays: 'flex justify-between',
        weekday: 'text-muted-foreground rounded-md w-10 font-semibold text-xs text-center',
        week: 'flex w-full mt-1.5 justify-between',
        day: 'h-10 w-10 text-center text-sm p-0 relative focus-within:relative focus-within:z-20',
        day_button:
          'h-10 w-10 p-0 font-semibold rounded-xl hover:bg-primary-soft hover:text-primary flex items-center justify-center transition-colors cursor-pointer',
        selected:
          'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground rounded-xl',
        today: 'bg-primary-soft text-primary rounded-xl font-bold',
        outside: 'text-muted-foreground/40',
        disabled: 'text-muted-foreground/30',
        range_middle: 'bg-primary-soft text-primary rounded-none',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left' ? (
            <ChevronLeft className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          ),
      }}
      {...props}
    />
  );
}
Calendar.displayName = 'Calendar';

export { Calendar };
