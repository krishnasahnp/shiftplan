'use client';
import * as React from 'react';
import { ThemeProvider as NextThemesProvider, useTheme } from 'next-themes';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/sonner';
import { NativeGuards } from './NativeGuards';
import { SplashOverlay } from './SplashOverlay';
import { playAlertSound } from '@/lib/sound';

function ThemeMetaSync() {
  const { resolvedTheme } = useTheme();
  React.useEffect(() => {
    const color = resolvedTheme === 'dark' ? '#000000' : '#004aad';
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    if (metas.length === 0) {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      meta.setAttribute('content', color);
      document.head.appendChild(meta);
    } else {
      metas.forEach((m) => m.setAttribute('content', color));
    }
  }, [resolvedTheme]);
  return null;
}

function ServiceWorkerRegister() {
  React.useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // SW registration skipped or failed in unsupported env
      });
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      (window as unknown as { __deferredInstallPrompt?: Event }).__deferredInstallPrompt = e;
    };
    const unlockAudio = () => {
      // Resume Web Audio context on first user gesture so notification chimes work later
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) {
          const ctx = new Ctx();
          if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
        }
      } catch {
        // ignore
      }
      void playAlertSound;
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('pointerdown', unlockAudio);
    };
  }, []);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <ThemeMetaSync />
        <ServiceWorkerRegister />
        <NativeGuards />
        <SplashOverlay />
        {children}
        <Toaster />
      </QueryClientProvider>
    </NextThemesProvider>
  );
}
