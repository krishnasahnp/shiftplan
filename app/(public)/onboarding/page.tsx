'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Building2, MapPin, PoundSterling, ShieldCheck, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

const SLIDES = [
  {
    icon: Building2,
    title: 'All your workplaces in one place',
    body: 'Manage client sites, team members, duty rosters, and live tasks from one calm mobile command centre.',
  },
  {
    icon: MapPin,
    title: 'Check in with a tap — right at the door',
    body: '50–100m geofence check-ins with live in-app camera fallback and automatic offline sync when signal drops.',
  },
  {
    icon: PoundSterling,
    title: 'Hours, pay & reports done for you',
    body: 'Automatic wage calculations, pay status tracking, and PDF/XLSX reports — with strict rate privacy per role.',
  },
];

export default function OnboardingPage() {
  const [step, setStep] = useState(0);
  const router = useRouter();

  const finish = () => {
    localStorage.setItem('shiftpilot_onboarded', '1');
    router.push('/login');
  };

  const slide = SLIDES[step];
  const Icon = slide.icon;

  return (
    <div className="flex flex-1 flex-col justify-between bg-background px-6 py-8 safe-top safe-bottom">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white font-bold text-sm">
            SP
          </div>
          <span className="text-lg font-bold tracking-tight">ShiftPilot</span>
        </div>
        <button
          type="button"
          onClick={finish}
          className="text-sm font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
        >
          Skip
        </button>
      </div>

      <div className="my-auto py-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.22 }}
            className="flex flex-col items-center text-center"
          >
            <div className="mb-8 flex h-32 w-32 items-center justify-center rounded-[36px] bg-primary-soft text-primary shadow-inner">
              <Icon className="h-14 w-14" strokeWidth={1.75} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{slide.title}</h1>
            <p className="mt-3 max-w-[300px] text-sm leading-relaxed text-muted-foreground">
              {slide.body}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="space-y-5">
        <div className="flex items-center justify-center gap-2">
          {SLIDES.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setStep(i)}
              aria-label={`Slide ${i + 1}`}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                i === step ? 'w-7 bg-primary' : 'w-2 bg-muted-foreground/30'
              }`}
            />
          ))}
        </div>

        <Button
          size="lg"
          className="w-full"
          onClick={() => {
            if (step < SLIDES.length - 1) setStep((s) => s + 1);
            else finish();
          }}
        >
          {step < SLIDES.length - 1 ? 'Next' : 'Get started'}
          <ArrowRight className="h-5 w-5" />
        </Button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          <span>Location is only captured at check-in &amp; check-out. Never tracked in background.</span>
        </div>
      </div>
    </div>
  );
}
