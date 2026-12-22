'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export function SplashOverlay() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (sessionStorage.getItem('sp_splash_seen')) return;
    sessionStorage.setItem('sp_splash_seen', '1');
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 260);
    return () => clearTimeout(t);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="fixed inset-0 z-[100] mx-auto flex max-w-[480px] flex-col items-center justify-center bg-[#004aad] text-white"
        >
          <motion.div
            initial={{ scale: 0.88, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="flex flex-col items-center gap-4"
          >
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/15 shadow-lg backdrop-blur-md">
              <svg viewBox="0 0 64 64" className="h-11 w-11">
                <circle
                  cx="32"
                  cy="32"
                  r="22"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="4"
                  strokeOpacity="0.3"
                />
                <path
                  d="M32 14v18l12 7"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="32" cy="32" r="3.5" fill="#ffffff" />
              </svg>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold tracking-tight">ShiftPilot</p>
              <p className="text-xs font-medium text-white/75">Workforce & Payroll</p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
