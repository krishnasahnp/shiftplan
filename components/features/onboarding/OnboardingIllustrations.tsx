'use client';
import { motion } from 'motion/react';

export function WorkplacesIllustration() {
  return (
    <svg
      viewBox="0 0 280 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-56 w-72 drop-shadow-[0_20px_40px_rgba(0,74,173,0.35)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="wp-card" x1="0" y1="0" x2="280" y2="220" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id="wp-accent" x1="60" y1="40" x2="220" y2="180" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>

      {/* Ambient glow */}
      <circle cx="140" cy="110" r="88" fill="#38bdf8" fillOpacity="0.14" />
      <circle cx="140" cy="110" r="62" stroke="#ffffff" strokeOpacity="0.16" strokeDasharray="5 5" />

      {/* Main command card */}
      <motion.g
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.45 }}
      >
        <rect x="44" y="34" width="192" height="148" rx="26" fill="url(#wp-card)" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="1.5" />
        {/* Header bar */}
        <rect x="62" y="52" width="76" height="10" rx="5" fill="#ffffff" fillOpacity="0.85" />
        <rect x="62" y="68" width="48" height="6" rx="3" fill="#ffffff" fillOpacity="0.45" />
        <rect x="176" y="50" width="42" height="20" rx="10" fill="#34d399" fillOpacity="0.25" stroke="#34d399" strokeOpacity="0.7" />
        <circle cx="187" cy="60" r="3.5" fill="#34d399" />
        <rect x="194" y="57.5" width="16" height="5" rx="2.5" fill="#d1fae5" />

        {/* Roster timeline bars */}
        <rect x="62" y="92" width="156" height="26" rx="11" fill="#0f172a" fillOpacity="0.35" stroke="#ffffff" strokeOpacity="0.12" />
        <circle cx="77" cy="105" r="7" fill="url(#wp-accent)" />
        <rect x="92" y="100" width="64" height="5" rx="2.5" fill="#ffffff" fillOpacity="0.85" />
        <rect x="92" y="108" width="40" height="4" rx="2" fill="#93c5fd" fillOpacity="0.7" />
        <rect x="170" y="99" width="38" height="12" rx="6" fill="#38bdf8" fillOpacity="0.25" />

        <rect x="62" y="126" width="156" height="26" rx="11" fill="#0f172a" fillOpacity="0.35" stroke="#ffffff" strokeOpacity="0.12" />
        <circle cx="77" cy="139" r="7" fill="#a78bfa" />
        <rect x="92" y="134" width="74" height="5" rx="2.5" fill="#ffffff" fillOpacity="0.85" />
        <rect x="92" y="142" width="48" height="4" rx="2" fill="#c4b5fd" fillOpacity="0.7" />
        <rect x="170" y="133" width="38" height="12" rx="6" fill="#a78bfa" fillOpacity="0.28" />
      </motion.g>

      {/* Floating site badge */}
      <motion.g
        animate={{ y: [-3, 3, -3] }}
        transition={{ repeat: Infinity, duration: 3.4, ease: 'easeInOut' }}
      >
        <rect x="166" y="152" width="84" height="38" rx="14" fill="#0b1f44" stroke="#60a5fa" strokeOpacity="0.6" strokeWidth="1.5" />
        <circle cx="184" cy="171" r="8" fill="#38bdf8" fillOpacity="0.25" />
        <path d="M180 175V167L184 164L188 167V175H180Z" fill="#7dd3fc" />
        <rect x="198" y="165" width="38" height="5" rx="2.5" fill="#ffffff" />
        <rect x="198" y="173" width="26" height="4" rx="2" fill="#93c5fd" />
      </motion.g>
    </svg>
  );
}

export function GeofenceIllustration() {
  return (
    <svg
      viewBox="0 0 280 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-56 w-72 drop-shadow-[0_20px_40px_rgba(0,74,173,0.35)]"
      aria-hidden="true"
    >
      {/* Geofence radar rings */}
      <motion.circle
        cx="140"
        cy="112"
        r="82"
        stroke="#38bdf8"
        strokeOpacity="0.25"
        strokeWidth="1.5"
        strokeDasharray="6 6"
        animate={{ scale: [0.96, 1.03, 0.96] }}
        transition={{ repeat: Infinity, duration: 3.2, ease: 'easeInOut' }}
      />
      <circle cx="140" cy="112" r="56" fill="#38bdf8" fillOpacity="0.12" stroke="#7dd3fc" strokeOpacity="0.45" strokeWidth="1.5" />
      <circle cx="140" cy="112" r="28" fill="#38bdf8" fillOpacity="0.22" />

      {/* Map Pin */}
      <motion.g
        animate={{ y: [-4, 2, -4] }}
        transition={{ repeat: Infinity, duration: 2.8, ease: 'easeInOut' }}
      >
        <path
          d="M140 52C123.431 52 110 65.4315 110 82C110 103.5 140 132 140 132C140 132 170 103.5 170 82C170 65.4315 156.569 52 140 52Z"
          fill="#ffffff"
        />
        <circle cx="140" cy="82" r="12" fill="#004aad" />
        <circle cx="140" cy="82" r="5" fill="#38bdf8" />
      </motion.g>

      {/* Check-in verified pill */}
      <motion.g
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <rect x="64" y="148" width="152" height="40" rx="20" fill="#0b1f44" stroke="#34d399" strokeOpacity="0.65" strokeWidth="1.5" />
        <circle cx="86" cy="168" r="10" fill="#34d399" fillOpacity="0.22" />
        <path d="M81.5 168L84.5 171L90.5 165" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="104" y="162" width="66" height="5" rx="2.5" fill="#ffffff" />
        <rect x="104" y="171" width="90" height="4" rx="2" fill="#a7f3d0" fillOpacity="0.8" />
      </motion.g>

      {/* Offline sync badge */}
      <rect x="184" y="34" width="64" height="26" rx="13" fill="#ffffff" fillOpacity="0.16" stroke="#ffffff" strokeOpacity="0.3" />
      <circle cx="198" cy="47" r="4" fill="#34d399" />
      <rect x="206" y="44.5" width="30" height="5" rx="2.5" fill="#ffffff" fillOpacity="0.9" />
    </svg>
  );
}

export function PayrollIllustration() {
  return (
    <svg
      viewBox="0 0 280 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-56 w-72 drop-shadow-[0_20px_40px_rgba(0,74,173,0.35)]"
      aria-hidden="true"
    >
      <circle cx="140" cy="110" r="84" fill="#60a5fa" fillOpacity="0.14" />

      {/* Finance & report card */}
      <rect x="46" y="36" width="188" height="144" rx="26" fill="#ffffff" fillOpacity="0.14" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="1.5" />

      {/* Bars */}
      <motion.rect
        x="72"
        y="112"
        width="20"
        height="42"
        rx="7"
        fill="#93c5fd"
        fillOpacity="0.65"
        initial={{ scaleY: 0.4 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 0.45 }}
      />
      <motion.rect
        x="102"
        y="92"
        width="20"
        height="62"
        rx="7"
        fill="#38bdf8"
        initial={{ scaleY: 0.4 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 0.5 }}
      />
      <motion.rect
        x="132"
        y="76"
        width="20"
        height="78"
        rx="7"
        fill="#ffffff"
        initial={{ scaleY: 0.4 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 0.55 }}
      />
      <motion.rect
        x="162"
        y="98"
        width="20"
        height="56"
        rx="7"
        fill="#34d399"
        initial={{ scaleY: 0.4 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 0.6 }}
      />
      <motion.rect
        x="192"
        y="84"
        width="20"
        height="70"
        rx="7"
        fill="#60a5fa"
        initial={{ scaleY: 0.4 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 0.65 }}
      />

      {/* Currency / privacy floating pill */}
      <motion.g
        animate={{ y: [-3, 3, -3] }}
        transition={{ repeat: Infinity, duration: 3.1, ease: 'easeInOut' }}
      >
        <rect x="44" y="148" width="108" height="40" rx="16" fill="#0b1f44" stroke="#38bdf8" strokeOpacity="0.65" strokeWidth="1.5" />
        <circle cx="65" cy="168" r="10" fill="#38bdf8" fillOpacity="0.25" />
        <text x="61" y="172.5" fill="#7dd3fc" fontSize="13" fontWeight="800">
          £
        </text>
        <rect x="82" y="162" width="54" height="5" rx="2.5" fill="#ffffff" />
        <rect x="82" y="171" width="38" height="4" rx="2" fill="#93c5fd" />
      </motion.g>

      {/* PDF / XLSX badge */}
      <rect x="172" y="32" width="76" height="30" rx="15" fill="#34d399" fillOpacity="0.22" stroke="#34d399" strokeOpacity="0.7" strokeWidth="1.2" />
      <rect x="186" y="44" width="48" height="6" rx="3" fill="#ecfdf5" />
    </svg>
  );
}
