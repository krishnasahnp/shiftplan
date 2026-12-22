'use client';
import Link from 'next/link';
import { ArrowLeft, Share, PlusSquare, Smartphone, BellRing, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export default function InstallPage() {
  return (
    <div className="flex-1 overflow-y-auto px-5 py-6 safe-top safe-bottom">
      <div className="mb-6 flex items-center gap-3">
        <Link
          href="/login"
          className="flex h-10 w-10 items-center justify-center rounded-2xl bg-muted"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-xl font-bold">Install ShiftPilot</h1>
          <p className="text-xs text-muted-foreground">Get the full native app experience</p>
        </div>
      </div>

      <div className="space-y-4">
        <Card>
          <CardContent className="p-5 space-y-3">
            <h2 className="text-base font-bold">Why install?</h2>
            <div className="flex items-center gap-3 text-sm">
              <BellRing className="h-5 w-5 text-primary shrink-0" />
              <span>Instant shift reminders &amp; urgent alerts (required on iPhone)</span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <WifiOff className="h-5 w-5 text-primary shrink-0" />
              <span>Offline check-ins &amp; cached duty roster</span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <Smartphone className="h-5 w-5 text-primary shrink-0" />
              <span>Full-screen standalone view without browser bars</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-3">
            <h2 className="text-base font-bold">iPhone / iPad (Safari)</h2>
            <ol className="space-y-2.5 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">
                <span className="font-bold text-foreground">1.</span> Tap{' '}
                <Share className="inline h-4 w-4 text-primary" /> <strong>Share</strong> at the bottom of Safari.
              </li>
              <li className="flex items-center gap-2">
                <span className="font-bold text-foreground">2.</span> Tap{' '}
                <PlusSquare className="inline h-4 w-4 text-primary" /> <strong>Add to Home Screen</strong>.
              </li>
              <li className="flex items-center gap-2">
                <span className="font-bold text-foreground">3.</span> Tap <strong>Add</strong> in the top-right.
              </li>
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-2">
            <h2 className="text-base font-bold">Android (Chrome)</h2>
            <p className="text-sm text-muted-foreground">
              Tap the Chrome menu (⋮) and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
            </p>
          </CardContent>
        </Card>

        <Button asChild size="lg" className="w-full">
          <Link href="/login">Continue to Login</Link>
        </Button>
      </div>
    </div>
  );
}
