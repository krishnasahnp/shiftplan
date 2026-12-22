'use client';
import * as React from 'react';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { AppHeader } from '@/components/app/AppHeader';
import { PinField } from '@/components/forms/PinField';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

function ChangePinInner() {
  const router = useRouter();
  const params = useSearchParams();
  const forced = params.get('forced') === '1';

  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [currentPin, setCurrentPin] = React.useState('');
  const [newPin, setNewPin] = React.useState('');
  const [confirmPin, setConfirmPin] = React.useState('');
  const [error, setError] = React.useState<string | undefined>();
  const [saving, setSaving] = React.useState(false);

  const handleStep = async (val: string) => {
    setError(undefined);
    if (step === 1 && val.length === 4) {
      setStep(2);
    } else if (step === 2 && val.length === 4) {
      if (val === currentPin) {
        setError('New PIN must differ from current PIN');
        setNewPin('');
        return;
      }
      setStep(3);
    } else if (step === 3 && val.length === 4) {
      if (val !== newPin) {
        setError('PINs do not match');
        setConfirmPin('');
        return;
      }
      setSaving(true);
      try {
        const res = await fetch('/api/auth/change-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPin, newPin }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Failed to update PIN');
          setStep(1);
          setCurrentPin('');
          setNewPin('');
          setConfirmPin('');
          return;
        }
        const raw = localStorage.getItem('shiftpilot_session');
        if (raw) {
          const s = JSON.parse(raw);
          localStorage.setItem('shiftpilot_session', JSON.stringify({ ...s, mustChangePin: false }));
        }
        toast.success('PIN updated successfully');
        router.replace('/dashboard');
      } finally {
        setSaving(false);
      }
    }
  };

  return (
    <div>
      <AppHeader
        title="Change PIN"
        subtitle={forced ? 'Required on first login' : `Step ${step} of 3`}
        backHref={forced ? undefined : '/more'}
      />

      <div className="p-4">
        <Card>
          <CardContent className="p-6 space-y-6 text-center">
            <div>
              <h2 className="text-lg font-bold">
                {step === 1
                  ? 'Enter your current PIN'
                  : step === 2
                    ? 'Choose a new 4-digit PIN'
                    : 'Confirm your new PIN'}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Avoid simple sequences like 1234 or repeated digits.
              </p>
            </div>

            {step === 1 ? (
              <PinField
                value={currentPin}
                onChange={setCurrentPin}
                onComplete={handleStep}
                showKeypad
                error={error}
                disabled={saving}
              />
            ) : step === 2 ? (
              <PinField
                value={newPin}
                onChange={setNewPin}
                onComplete={handleStep}
                showKeypad
                error={error}
                disabled={saving}
              />
            ) : (
              <PinField
                value={confirmPin}
                onChange={setConfirmPin}
                onComplete={handleStep}
                showKeypad
                error={error}
                disabled={saving}
              />
            )}

            {step > 1 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStep(1);
                  setCurrentPin('');
                  setNewPin('');
                  setConfirmPin('');
                  setError(undefined);
                }}
              >
                Start over
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function ChangePinPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading...</div>}>
      <ChangePinInner />
    </Suspense>
  );
}
