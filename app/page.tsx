'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';

export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    const onboarded = localStorage.getItem('shiftpilot_onboarded') === '1';
    const hasSession = Boolean(localStorage.getItem('shiftpilot_session'));
    if (hasSession) {
      router.replace('/dashboard');
    } else if (onboarded) {
      router.replace('/login');
    } else {
      router.replace('/onboarding');
    }
  }, [router]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-[#004aad] text-white">
      <motion.div
        animate={{ scale: [0.96, 1.04, 0.96] }}
        transition={{ repeat: Infinity, duration: 1.6 }}
        className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white/15"
      >
        <span className="text-2xl font-bold">SP</span>
      </motion.div>
    </div>
  );
}
