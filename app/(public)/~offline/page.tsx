'use client';
import Link from 'next/link';
import { WifiOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function OfflineFallbackPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-500/15 text-amber-600">
        <WifiOff className="h-8 w-8" />
      </div>
      <h1 className="text-2xl font-bold">You&apos;re offline</h1>
      <p className="mt-2 max-w-[280px] text-sm text-muted-foreground">
        This page isn&apos;t cached yet. Open your Dashboard or Check-in to use offline mode.
      </p>
      <div className="mt-6 flex flex-col gap-2.5 w-full max-w-[240px]">
        <Button asChild>
          <Link href="/dashboard">Go to Dashboard</Link>
        </Button>
        <Button variant="outline" onClick={() => window.location.reload()}>
          <RefreshCw className="h-4 w-4" />
          Retry connection
        </Button>
      </div>
    </div>
  );
}
