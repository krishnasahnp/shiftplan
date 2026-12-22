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
    const t = setTimeout(() => setVisible(false), 700);
    return () => clearTimeout(t);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="fixed inset-0 z-[100] mx-auto flex max-w-[480px] flex-col items-center justify-between overflow-hidden bg-gradient-to-br from-[#020b1f] via-[#00317a] to-[#004aad] px-6 py-10 text-white safe-top safe-bottom"
        >
          {/* Ambient radial glow */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div className="absolute -left-20 -top-20 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />
            <div className="absolute -right-20 bottom-1/4 h-72 w-72 rounded-full bg-indigo-400/20 blur-3xl" />
          </div>

          {/* Top App Icon & Brand Pill */}
          <motion.div
            initial={{ y: -8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="relative z-10 flex items-center gap-2.5 rounded-full bg-white/12 px-3.5 py-1.5 ring-1 ring-white/25 backdrop-blur-md"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-[#004aad] shadow-xs">
              <svg viewBox="0 0 64 64" className="h-4 w-4" aria-hidden="true">
                <circle cx="32" cy="32" r="20" fill="none" stroke="currentColor" strokeWidth="4" strokeOpacity="0.25" />
                <path d="M32 16v16l10 6" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="32" cy="32" r="3.5" fill="currentColor" />
              </svg>
            </div>
            <span className="text-xs font-bold tracking-wide text-white">ShiftPlan</span>
          </motion.div>

          {/* Animated App Icon & Logo */}
          <motion.div
            initial={{ scale: 0.84, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="relative z-10 flex flex-col items-center gap-4"
          >
            <motion.div
              animate={{
                boxShadow: [
                  '0 0 0 0 rgba(255,255,255,0.18)',
                  '0 0 0 14px rgba(255,255,255,0)',
                ],
              }}
              transition={{ repeat: Infinity, duration: 1.6, ease: 'easeOut' }}
              className="flex h-24 w-24 items-center justify-center rounded-[28px] bg-white/15 ring-1 ring-white/30 backdrop-blur-xl shadow-2xl"
            >
              <svg viewBox="0 0 64 64" className="h-13 w-13" aria-hidden="true">
                <motion.circle
                  cx="32"
                  cy="32"
                  r="22"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="3.5"
                  strokeOpacity="0.3"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                />
                <motion.path
                  d="M32 15v17l11 6.5"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.45, delay: 0.1, ease: 'easeOut' }}
                />
                <motion.circle
                  cx="32"
                  cy="32"
                  r="3.8"
                  fill="#ffffff"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.15, type: 'spring' }}
                />
              </svg>
            </motion.div>

            <motion.div
              initial={{ y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.12, duration: 0.28 }}
              className="text-center"
            >
              <p className="text-[28px] font-extrabold tracking-tight text-white">ShiftPlan</p>
              <p className="mt-0.5 text-xs font-medium tracking-wide text-white/75">
                Workforce, Attendance &amp; Payroll
              </p>
            </motion.div>
          </motion.div>

          {/* Bottom attribution */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.3 }}
            className="relative z-10 text-[11px] font-medium tracking-wider text-white/65"
          >
            Product by Inflancer
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
