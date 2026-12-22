'use client';
import { useEffect, useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, X } from 'lucide-react';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { useUiStore } from '@/lib/stores/ui-store';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPrompt({ triggerOnMount = false }: { triggerOnMount?: boolean }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [open, setOpen] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [isMobileBrowser, setIsMobileBrowser] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const { installSnoozedUntil, snoozeInstall } = useUiStore();

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      // @ts-expect-error Safari standalone property
      Boolean(window.navigator.standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    const ios =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIos(ios);
    const iosSafari = ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    setIsIosSafari(iosSafari);

    const mobile =
      ios || /Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua) || window.innerWidth <= 768;
    setIsMobileBrowser(mobile && !standalone);

    const existing = (window as unknown as { __deferredInstallPrompt?: BeforeInstallPromptEvent })
      .__deferredInstallPrompt;
    if (existing) setDeferredPrompt(existing);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      (window as unknown as { __deferredInstallPrompt?: BeforeInstallPromptEvent }).__deferredInstallPrompt =
        e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [triggerOnMount]);

  if (isStandalone) return null;

  const snoozed = Boolean(installSnoozedUntil && Date.now() < installSnoozedUntil);

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      setOpen(false);
    } else {
      setOpen(true);
    }
  };

  return (
    <>
      {/* Sticky Top Mobile App Install Alert */}
      {isMobileBrowser && !snoozed ? (
        <div className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-primary/25 bg-primary px-3.5 py-2 text-white shadow-md safe-top">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <Smartphone className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold">Install ShiftPlan App</p>
              <p className="truncate text-[10px] text-white/80">
                Offline access &amp; lock-screen alerts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-primary shadow-xs active:scale-95 cursor-pointer"
            >
              Install
            </button>
            <button
              type="button"
              onClick={() => snoozeInstall()}
              aria-label="Dismiss install alert"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="h-auto max-h-[65dvh]">
          <DrawerHeader>
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-white">
              <Smartphone className="h-6 w-6" />
            </div>
            <DrawerTitle>Install ShiftPlan</DrawerTitle>
            <DrawerDescription>
              Add ShiftPlan to your Home Screen for full-screen access, offline check-ins, and instant push alerts.
            </DrawerDescription>
          </DrawerHeader>

          {isIos ? (
            <div className="my-3 space-y-3 rounded-2xl bg-muted p-4 text-sm">
              {!isIosSafari ? (
                <p className="text-xs font-semibold text-primary">
                  On iPhone/iPad, tap the Share button or open this page in Safari to add to Home Screen:
                </p>
              ) : null}
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                  1
                </span>
                <span className="flex items-center gap-1.5 font-medium">
                  Tap <Share className="inline h-4 w-4 text-primary" /> <strong>Share</strong> in {isIosSafari ? "Safari's toolbar" : 'your browser bar'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                  2
                </span>
                <span className="flex items-center gap-1.5 font-medium">
                  Scroll and tap <PlusSquare className="inline h-4 w-4 text-primary" /> <strong>Add to Home Screen</strong>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                  3
                </span>
                <span className="font-medium">
                  Tap <strong>Add</strong> in the top-right corner
                </span>
              </div>
            </div>
          ) : (
            <div className="my-3 rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
              Tap your browser menu (⋮) and select <strong>Install app</strong> or{' '}
              <strong>Add to Home screen</strong>.
            </div>
          )}

          <DrawerFooter>
            {!isIos && deferredPrompt ? (
              <Button onClick={handleInstall} size="lg" className="w-full">
                <Download className="h-5 w-5" />
                Install App
              </Button>
            ) : null}
            <Button
              variant="ghost"
              onClick={() => {
                snoozeInstall();
                setOpen(false);
              }}
            >
              Maybe later
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
