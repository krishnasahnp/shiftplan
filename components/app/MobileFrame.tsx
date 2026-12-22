import * as React from 'react';
import { cn } from '@/lib/utils';

export function MobileFrame({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="min-h-dvh w-full bg-slate-200/70 dark:bg-black flex justify-center">
      <div
        className={cn(
          'relative flex h-dvh min-h-dvh w-full sm:max-w-[480px] flex-col overflow-hidden bg-background text-foreground pt-1 shadow-2xl sm:border-x sm:border-border/60',
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}
