'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Download,
  MapPin,
  Monitor,
  Moon,
  PlusSquare,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import {
  GeofenceIllustration,
  PayrollIllustration,
  WorkplacesIllustration,
} from '@/components/features/onboarding/OnboardingIllustrations';
import { registerWebPush } from '@/lib/push/client';
import { cn } from '@/lib/utils';

const SLIDES = [
  {
    Illustration: WorkplacesIllustration,
    eyebrow: 'Command Centre',
    title: 'All your workplaces in one place',
    body: 'Manage client sites, team members, duty rosters, and live tasks from one calm mobile command centre.',
  },
  {
    Illustration: GeofenceIllustration,
    eyebrow: 'Geofenced Attendance',
    title: 'Check in with a tap — right at the door',
    body: '50–100m geofence check-ins with live in-app camera fallback and automatic offline sync when signal drops.',
  },
  {
    Illustration: PayrollIllustration,
    eyebrow: 'Payroll & Reports',
    title: 'Hours, pay & reports done for you',
    body: 'Automatic wage calculations, pay status tracking, and PDF/XLSX reports — with strict rate privacy per role.',
  },
];

type PermState = 'idle' | 'granted' | 'denied' | 'unsupported';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const THEME_OPTIONS = [
  {
    id: 'light' as const,
    label: 'Light',
    subtitle: 'Crisp daylight',
    icon: Sun,
    previewBg: 'bg-white border-slate-200',
    previewBar: 'bg-slate-200',
    previewAccent: 'bg-[#004aad]',
  },
  {
    id: 'dark' as const,
    label: 'Dark',
    subtitle: 'Pure OLED black',
    icon: Moon,
    previewBg: 'bg-black border-white/15',
    previewBar: 'bg-white/15',
    previewAccent: 'bg-sky-400',
  },
  {
    id: 'system' as const,
    label: 'Auto',
    subtitle: 'Match device',
    icon: Monitor,
    previewBg: 'bg-gradient-to-br from-white via-slate-200 to-black border-white/20',
    previewBar: 'bg-slate-400/60',
    previewAccent: 'bg-[#004aad]',
  },
];

export default function OnboardingPage() {
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<'slides' | 'setup'>('slides');
  const [themeSheetOpen, setThemeSheetOpen] = useState(false);
  const [installSheetOpen, setInstallSheetOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isSecure, setIsSecure] = useState(true);
  const [locStatus, setLocStatus] = useState<PermState>('idle');
  const [locHint, setLocHint] = useState<string | null>(null);
  const [notifStatus, setNotifStatus] = useState<PermState>('idle');
  const [notifHint, setNotifHint] = useState<string | null>(null);

  const router = useRouter();
  const { theme = 'system', setTheme } = useTheme();

  // Show onboarding only once & detect PWA install support
  useEffect(() => {
    const onboarded = localStorage.getItem('shiftpilot_onboarded') === '1';
    if (onboarded) {
      const hasSession = Boolean(localStorage.getItem('shiftpilot_session'));
      router.replace(hasSession ? '/dashboard' : '/login');
      return;
    }
    setReady(true);
    setIsSecure(window.isSecureContext);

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
    setIsIosSafari(ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua));

    const existingPrompt = (window as unknown as { __deferredInstallPrompt?: BeforeInstallPromptEvent })
      .__deferredInstallPrompt;
    if (existingPrompt) setDeferredPrompt(existingPrompt);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      (window as unknown as { __deferredInstallPrompt?: BeforeInstallPromptEvent }).__deferredInstallPrompt =
        e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      (window as unknown as { __deferredInstallPrompt?: BeforeInstallPromptEvent }).__deferredInstallPrompt =
        undefined;
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [router]);

  // Check current browser permission states when entering setup phase
  useEffect(() => {
    if (phase !== 'setup') return;
    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') setNotifStatus('granted');
      else if (Notification.permission === 'denied') setNotifStatus('denied');
    } else {
      setNotifStatus('unsupported');
    }
    if (typeof navigator !== 'undefined' && 'permissions' in navigator) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (res.state === 'granted') setLocStatus('granted');
          else if (res.state === 'denied') setLocStatus('denied');
        })
        .catch(() => {});
    }
  }, [phase]);

  const finish = () => {
    localStorage.setItem('shiftpilot_onboarded', '1');
    router.push('/login');
  };

  const requestLocation = () => {
    setLocHint(null);
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setLocStatus('denied');
      setLocHint('Location requires HTTPS (open your Vercel HTTPS URL or localhost).');
      return;
    }
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setLocStatus('unsupported');
      setLocHint('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => {
        setLocStatus('granted');
        setLocHint(null);
      },
      (err) => {
        // Fallback to coarse accuracy if high-accuracy GPS times out indoors
        if (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE) {
          navigator.geolocation.getCurrentPosition(
            () => {
              setLocStatus('granted');
              setLocHint(null);
            },
            () => {
              setLocStatus('denied');
              setLocHint('Allow Location in your browser site settings and tap Retry.');
            },
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
          );
          return;
        }
        setLocStatus('denied');
        setLocHint('Location permission was blocked. Allow it in browser settings.');
      },
      { enableHighAccuracy: true, timeout: 6000 },
    );
  };

  const requestNotifications = async () => {
    setNotifHint(null);
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setNotifStatus('denied');
      setNotifHint('Notifications require HTTPS (open your Vercel HTTPS URL or localhost).');
      return;
    }
    if (isIos && !isStandalone) {
      setNotifStatus('denied');
      setNotifHint('On iPhone, install ShiftPlan to Home Screen first to enable push alerts.');
      setInstallSheetOpen(true);
      return;
    }
    const res = await registerWebPush();
    if (res.ok) {
      setNotifStatus('granted');
      setNotifHint(null);
    } else if (res.reason === 'unsupported') {
      setNotifStatus('unsupported');
      setNotifHint('Notifications are not supported in this browser.');
    } else {
      setNotifStatus('denied');
      setNotifHint('Notification permission was blocked. Allow it in browser settings.');
    }
  };

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') setIsStandalone(true);
      setDeferredPrompt(null);
    } else {
      setInstallSheetOpen(true);
    }
  };

  const enterSetupPhase = () => {
    setPhase('setup');
    if (localStorage.getItem('shiftpilot_theme_prompted') !== '1') {
      setThemeSheetOpen(true);
      localStorage.setItem('shiftpilot_theme_prompted', '1');
    }
  };

  if (!ready) {
    return <div className="flex flex-1 bg-[#020b1f]" />;
  }

  const slide = SLIDES[step];
  const Illustration = slide.Illustration;

  return (
    <div className="relative flex min-h-dvh flex-1 flex-col justify-between overflow-hidden bg-gradient-to-br from-[#020b1f] via-[#00317a] to-[#004aad] px-6 py-7 text-white safe-top safe-bottom">
      {/* Full-screen ambient background glows */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-indigo-400/20 blur-3xl" />
        <div className="absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.8) 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />
      </div>

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="/icon.svg"
            alt="ShiftPlan"
            className="h-9 w-9 rounded-xl shadow-sm ring-1 ring-white/25"
          />
          <span className="text-lg font-bold tracking-tight text-white">ShiftPlan</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setThemeSheetOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-full bg-white/12 px-3 text-xs font-semibold text-white/90 ring-1 ring-white/20 backdrop-blur-md transition hover:bg-white/20 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Moon className="h-3.5 w-3.5" />
            ) : theme === 'light' ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Monitor className="h-3.5 w-3.5" />
            )}
            <span className="capitalize">{theme === 'system' ? 'Auto' : theme}</span>
          </button>

          <button
            type="button"
            onClick={finish}
            className="text-sm font-semibold text-white/75 transition hover:text-white cursor-pointer"
          >
            Skip
          </button>
        </div>
      </div>

      {/* Main Content */}
      {phase === 'slides' ? (
        <>
          <div className="relative z-10 my-auto py-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -28 }}
                transition={{ duration: 0.24 }}
                className="flex flex-col items-center text-center"
              >
                <div className="mb-5 flex items-center justify-center">
                  <Illustration />
                </div>

                <span className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-200 ring-1 ring-white/20 backdrop-blur-md">
                  <Sparkles className="h-3 w-3" />
                  {slide.eyebrow}
                </span>

                <h1 className="max-w-[320px] text-2xl font-bold tracking-tight text-white">
                  {slide.title}
                </h1>
                <p className="mt-2.5 max-w-[310px] text-sm leading-relaxed text-white/75">
                  {slide.body}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="relative z-10 space-y-4">
            <div className="flex items-center justify-center gap-2">
              {SLIDES.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setStep(i)}
                  aria-label={`Slide ${i + 1}`}
                  className={cn(
                    'h-2 rounded-full transition-all cursor-pointer',
                    i === step ? 'w-8 bg-white' : 'w-2 bg-white/30 hover:bg-white/50',
                  )}
                />
              ))}
            </div>

            <Button
              size="lg"
              className="w-full bg-white text-[#004aad] hover:bg-white/95 shadow-xl shadow-black/25"
              onClick={() => {
                if (step < SLIDES.length - 1) setStep((s) => s + 1);
                else enterSetupPhase();
              }}
            >
              {step < SLIDES.length - 1 ? 'Next' : 'Get started'}
              <ArrowRight className="h-5 w-5" />
            </Button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-white/70">
              <ShieldCheck className="h-3.5 w-3.5 text-sky-300" />
              <span>Location is only captured at check-in &amp; check-out. Never tracked in background.</span>
            </div>
          </div>
        </>
      ) : (
        <>
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative z-10 my-auto space-y-4 py-4"
          >
            <div className="text-center">
              <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-200 ring-1 ring-white/20">
                <Sparkles className="h-3 w-3" />
                Quick Setup
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Enable Location &amp; Alerts
              </h1>
              <p className="mt-1.5 text-sm text-white/75">
                Allow permissions so clock-ins and shift reminders work smoothly.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              {/* Location Permission Card */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur-md">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-400/20 text-sky-200">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Location Access</p>
                    <p className="text-xs text-white/70">
                      Verifies you are within the workplace geofence at check-in.
                    </p>
                    {locHint || !isSecure ? (
                      <p className="mt-1 text-[11px] font-medium text-amber-200">
                        {locHint || 'Requires HTTPS (use your Vercel URL or localhost).'}
                      </p>
                    ) : null}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={requestLocation}
                  disabled={locStatus === 'granted'}
                  className={cn(
                    'shrink-0 rounded-xl font-bold',
                    locStatus === 'granted'
                      ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/50'
                      : 'bg-white text-[#004aad] hover:bg-white/90',
                  )}
                >
                  {locStatus === 'granted' ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Allowed
                    </>
                  ) : locStatus === 'denied' ? (
                    'Retry'
                  ) : (
                    'Allow'
                  )}
                </Button>
              </div>

              {/* Notifications Permission Card */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur-md">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-400/20 text-indigo-200">
                    <Bell className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Push Notifications</p>
                    <p className="text-xs text-white/70">
                      Get instant roster updates, shift reminders, and supervisor alerts.
                    </p>
                    {notifHint || !isSecure ? (
                      <p className="mt-1 text-[11px] font-medium text-amber-200">
                        {notifHint || 'Requires HTTPS (use your Vercel URL or localhost).'}
                      </p>
                    ) : null}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={requestNotifications}
                  disabled={notifStatus === 'granted'}
                  className={cn(
                    'shrink-0 rounded-xl font-bold',
                    notifStatus === 'granted'
                      ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/50'
                      : 'bg-white text-[#004aad] hover:bg-white/90',
                  )}
                >
                  {notifStatus === 'granted' ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Allowed
                    </>
                  ) : notifStatus === 'denied' ? (
                    'Retry'
                  ) : (
                    'Allow'
                  )}
                </Button>
              </div>

              {/* Install as App Card (iPhone Safari, Android Chrome & All Browsers) */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur-md">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/20 text-emerald-200">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Install ShiftPlan App</p>
                    <p className="text-xs text-white/70">
                      {isIos
                        ? 'Add to iPhone Home Screen for full-screen & push alerts.'
                        : 'Install on your phone for offline check-ins & alerts.'}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleInstallApp()}
                  disabled={isStandalone}
                  className={cn(
                    'shrink-0 rounded-xl font-bold',
                    isStandalone
                      ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/50'
                      : 'bg-white text-[#004aad] hover:bg-white/90',
                  )}
                >
                  {isStandalone ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Installed
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Install
                    </>
                  )}
                </Button>
              </div>

              {/* Theme Preference Trigger */}
              <button
                type="button"
                onClick={() => setThemeSheetOpen(true)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white/10 p-4 text-left ring-1 ring-white/20 backdrop-blur-md transition hover:bg-white/15 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-200">
                    {theme === 'dark' ? (
                      <Moon className="h-5 w-5" />
                    ) : theme === 'light' ? (
                      <Sun className="h-5 w-5" />
                    ) : (
                      <Monitor className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Theme Preference</p>
                    <p className="text-xs text-white/70">
                      Currently set to{' '}
                      <span className="font-semibold capitalize text-white">
                        {theme === 'system' ? 'Auto' : theme}
                      </span>
                    </p>
                  </div>
                </div>
                <span className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white">
                  Change
                </span>
              </button>
            </div>
          </motion.div>

          <div className="relative z-10 space-y-3">
            <Button
              size="lg"
              className="w-full bg-white text-[#004aad] hover:bg-white/95 shadow-xl shadow-black/25"
              onClick={finish}
            >
              Continue to Sign In
              <ArrowRight className="h-5 w-5" />
            </Button>
          </div>
        </>
      )}

      {/* 40%-height Theme Preference Bottom Sheet */}
      <Drawer open={themeSheetOpen} onOpenChange={setThemeSheetOpen}>
        <DrawerContent className="!h-[42dvh] !max-h-[45dvh]">
          <DrawerHeader>
            <DrawerTitle>Choose Appearance</DrawerTitle>
            <DrawerDescription>
              Pick Light, Pure Black Dark, or Auto to match your device.
            </DrawerDescription>
          </DrawerHeader>

          <div className="grid grid-cols-3 gap-3 py-2">
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  className={cn(
                    'flex flex-col items-center rounded-2xl border p-3 text-center transition-all cursor-pointer active:scale-95',
                    selected
                      ? 'border-primary bg-primary-soft/60 ring-2 ring-primary/30'
                      : 'border-border bg-muted/40 hover:bg-muted/70',
                  )}
                >
                  <div
                    className={cn(
                      'mb-2.5 flex h-12 w-full flex-col justify-between rounded-xl border p-2',
                      opt.previewBg,
                    )}
                  >
                    <div className={cn('h-1.5 w-8 rounded-full', opt.previewAccent)} />
                    <div className="space-y-1">
                      <div className={cn('h-1 w-full rounded-full', opt.previewBar)} />
                      <div className={cn('h-1 w-2/3 rounded-full', opt.previewBar)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-bold">
                    <Icon className="h-3.5 w-3.5 text-primary" />
                    <span>{opt.label}</span>
                  </div>
                  <span className="mt-0.5 text-[10px] text-muted-foreground">{opt.subtitle}</span>
                </button>
              );
            })}
          </div>

          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={() => setThemeSheetOpen(false)}>
              Done
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Install as App Bottom Sheet (iPhone Safari & All Browsers) */}
      <Drawer open={installSheetOpen} onOpenChange={setInstallSheetOpen}>
        <DrawerContent className="h-auto max-h-[65dvh]">
          <DrawerHeader>
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-white">
              <Smartphone className="h-6 w-6" />
            </div>
            <DrawerTitle>Install ShiftPlan App</DrawerTitle>
            <DrawerDescription>
              Add ShiftPlan to your Home Screen for full-screen access, offline check-ins, and lock-screen push alerts.
            </DrawerDescription>
          </DrawerHeader>

          {isIos ? (
            <div className="my-3 space-y-3 rounded-2xl bg-muted p-4 text-sm">
              {!isIosSafari ? (
                <p className="text-xs font-semibold text-primary">
                  On iPhone/iPad, open this link in Safari or tap Share in your browser bar:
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
              Open your browser menu (⋮ or ⋯) and select <strong>Install app</strong> or{' '}
              <strong>Add to Home screen</strong>.
            </div>
          )}

          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={() => setInstallSheetOpen(false)}>
              Got it
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
