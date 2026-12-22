'use client';
import * as React from 'react';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { PhoneCall, MessageCircle, ShieldAlert, ShieldCheck, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { PhoneField } from '@/components/forms/PhoneField';
import { PinField } from '@/components/forms/PinField';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { seedDemoDatabaseIfEmpty } from '@/lib/db/seed-demo';

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [phone, setPhone] = React.useState(params.get('phone') || '');
  const [pin, setPin] = React.useState('');
  const [error, setError] = React.useState<string | undefined>();
  const [shakeKey, setShakeKey] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [lockedUntil, setLockedUntil] = React.useState<number | null>(null);
  const [now, setNow] = React.useState(() => Date.now());
  const [forgotOpen, setForgotOpen] = React.useState(false);

  React.useEffect(() => {
    if (!params.get('phone')) {
      const saved = localStorage.getItem('shiftpilot_last_phone');
      if (saved) setPhone(saved);
    }
  }, [params]);

  React.useEffect(() => {
    if (!lockedUntil) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [lockedUntil]);

  const lockRemainingSec = lockedUntil ? Math.max(0, Math.ceil((lockedUntil - now) / 1000)) : 0;
  const isLocked = lockRemainingSec > 0;

  const submitLogin = async (enteredPin: string) => {
    if (loading || isLocked) return;
    setLoading(true);
    setError(undefined);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, pin: enteredPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPin('');
        setShakeKey((k) => k + 1);
        if (res.status === 423 && data.lockedUntil) {
          setLockedUntil(new Date(data.lockedUntil).getTime());
        }
        setError(data.error || 'Login failed');
        return;
      }

      const session = {
        userId: data.userId,
        orgId: data.orgId,
        role: data.role,
        fullName: data.fullName,
        phone: data.phone,
        mustChangePin: data.mustChangePin,
      };
      localStorage.setItem('shiftpilot_session', JSON.stringify(session));
      if (phone) localStorage.setItem('shiftpilot_last_phone', phone);
      localStorage.setItem('shiftpilot_onboarded', '1');
      await seedDemoDatabaseIfEmpty(session.orgId);

      toast.success(`Welcome back, ${data.fullName.split(' ')[0]}`);
      if (data.mustChangePin) {
        router.replace('/more/profile/change-pin?forced=1');
      } else {
        router.replace('/dashboard');
      }
    } catch {
      setError('Network error. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex flex-1 flex-col overflow-y-auto bg-[#004aad] dark:bg-black no-scrollbar">
      {/* Creative Brand Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#003b8e] via-[#004aad] to-[#1d6ce0] dark:from-black dark:via-[#050a18] dark:to-[#001a4d] px-6 pb-12 pt-10 text-white rounded-b-[32px] safe-top">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-10 bottom-0 h-32 w-32 rounded-full bg-indigo-400/20 blur-2xl" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.85) 1px, transparent 0)',
            backgroundSize: '20px 20px',
          }}
        />

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="relative z-10 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#004aad] shadow-lg shadow-black/20 ring-2 ring-white/30">
                <svg viewBox="0 0 64 64" className="h-7 w-7" aria-hidden="true">
                  <circle
                    cx="32"
                    cy="32"
                    r="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeOpacity="0.25"
                  />
                  <path
                    d="M32 15v17l11 6.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="32" cy="32" r="3.8" fill="currentColor" />
                </svg>
              </div>
              <div>
                <span className="block text-xl font-extrabold tracking-tight text-white">
                  ShiftPlan
                </span>
                <span className="block text-[10px] font-semibold tracking-wider text-white/70">
                  Product by Inflancer
                </span>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wide ring-1 ring-white/20 backdrop-blur-md">
              UK Operations
            </span>
          </div>

          <div className="pt-1">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-white">
              Welcome back
            </h1>
            <p className="mt-1 text-sm text-white/80">
              Enter your mobile number and 4-digit PIN to clock in or manage your team.
            </p>
          </div>
        </motion.div>
      </div>

      {/* Floating Auth Card */}
      <div className="relative z-20 -mt-6 flex flex-1 flex-col justify-between bg-background/95 rounded-t-[28px] px-5 pt-5 pb-6 safe-bottom">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.05 }}
          className="rounded-[28px] border border-border/80 bg-card p-5 shadow-[0_12px_36px_-12px_rgba(0,74,173,0.18)] dark:shadow-none space-y-5"
        >
          <div className="space-y-2">
            <Label htmlFor="login-phone">Mobile Number</Label>
            <PhoneField
              id="login-phone"
              value={phone}
              onChange={setPhone}
              defaultCountry="GB"
              autoDetectCountry={false}
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>4-Digit PIN</Label>
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                Forgot PIN?
              </button>
            </div>
            <PinField
              value={pin}
              onChange={setPin}
              onComplete={(v) => submitLogin(v)}
              showKeypad
              error={error}
              shakeKey={shakeKey}
              disabled={loading || isLocked}
            />
          </div>

          {isLocked ? (
            <div className="flex items-center gap-2.5 rounded-2xl bg-red-500/10 p-3.5 text-xs font-semibold text-danger">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              <span>
                Too many failed attempts. Try again in {Math.floor(lockRemainingSec / 60)}:
                {String(lockRemainingSec % 60).padStart(2, '0')}.
              </span>
            </div>
          ) : null}
        </motion.div>

        <div className="mt-5 space-y-3">
          <Button
            size="lg"
            className="w-full shadow-lg shadow-primary/20"
            disabled={loading || pin.length !== 4 || isLocked}
            onClick={() => submitLogin(pin)}
          >
            {loading ? 'Signing in...' : 'Sign in'}
            {!loading ? <ArrowRight className="h-5 w-5" /> : null}
          </Button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            <span>Protected by Argon2id PIN security</span>
          </div>
        </div>
      </div>

      <Drawer open={forgotOpen} onOpenChange={setForgotOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Reset your PIN</DrawerTitle>
            <DrawerDescription>
              For security, PINs can only be reset by your supervisor. Contact them to get a temporary PIN.
            </DrawerDescription>
          </DrawerHeader>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Button asChild variant="outline">
              <a href="tel:+447879920582">
                <PhoneCall className="h-4 w-4" />
                Call Supervisor
              </a>
            </Button>
            <Button asChild>
              <a
                href="https://wa.me/447879920582?text=Hi%2C%20could%20you%20reset%20my%20ShiftPilot%20PIN%3F"
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </a>
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex-1 bg-background" />}>
      <LoginInner />
    </Suspense>
  );
}
