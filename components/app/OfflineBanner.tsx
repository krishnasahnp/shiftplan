'use client';
import { WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useUiStore } from '@/lib/stores/ui-store';

export function OfflineBanner() {
  const isOnline = useUiStore((s) => s.isOnline);

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="overflow-hidden bg-amber-500 text-amber-950"
        >
          <div className="flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-bold">
            <WifiOff className="h-3.5 w-3.5" />
            <span>You&apos;re offline — changes will sync automatically</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
