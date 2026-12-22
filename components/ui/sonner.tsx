'use client';
import { useTheme } from 'next-themes';
import { Toaster as Sonner } from 'sonner';

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = 'system' } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      position="top-center"
      richColors
      offset={0}
      mobileOffset={0}
      style={{ '--width': 'min(100vw, 480px)' } as React.CSSProperties}
      className="toaster group !top-0 !left-1/2 !-translate-x-1/2 !w-full !max-w-[480px]"
      toastOptions={{
        classNames: {
          toast:
            'group toast !w-full !max-w-[480px] rounded-b-2xl rounded-t-none border-x-0 border-t-0 border-b border-border/80 bg-card/95 text-foreground shadow-[0_14px_40px_-10px_rgba(0,74,173,0.4)] backdrop-blur-xl px-4 py-3.5 safe-top font-sans',
          title: 'text-sm font-bold tracking-tight',
          description: 'text-xs text-muted-foreground font-medium',
          success:
            'border-emerald-500/40 bg-emerald-950/90 text-emerald-50 dark:bg-emerald-950/95',
          error:
            'border-red-500/45 bg-red-950/90 text-red-50 dark:bg-red-950/95',
          warning:
            'border-amber-500/45 bg-amber-950/90 text-amber-50 dark:bg-amber-950/95',
          info:
            'border-primary/40 bg-card/95 text-foreground',
          actionButton:
            'bg-primary text-primary-foreground rounded-xl px-3 py-1.5 text-xs font-bold',
          cancelButton:
            'bg-muted text-muted-foreground rounded-xl px-3 py-1.5 text-xs font-semibold',
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
