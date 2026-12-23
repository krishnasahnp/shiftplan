'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';

export type GenderType = 'male' | 'female' | 'other';

const FEMALE_NAMES = new Set([
  'sarah',
  'priya',
  'emma',
  'maria',
  'elena',
  'sofia',
  'olivia',
  'sophia',
  'amara',
  'chloe',
  'hannah',
  'suvekxa',
  'subekchha',
  'anita',
  'sita',
  'maya',
  'zara',
  'grace',
  'lily',
  'mia',
]);

export function inferGender(fullName?: string | null, explicit?: string | null): 'male' | 'female' {
  if (explicit === 'female') return 'female';
  if (explicit === 'male') return 'male';
  const first = (fullName || '').trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (FEMALE_NAMES.has(first)) return 'female';
  return 'male';
}

interface PersonAvatarProps {
  name?: string | null;
  gender?: string | null;
  className?: string;
}

export function PersonAvatar({ name, gender, className }: PersonAvatarProps) {
  const g = inferGender(name, gender);
  const isFemale = g === 'female';

  return (
    <div
      className={cn(
        'relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border',
        isFemale
          ? 'border-pink-400/50 bg-gradient-to-br from-pink-500/20 via-rose-500/15 to-purple-500/25 text-pink-600 dark:text-pink-300'
          : 'border-sky-400/50 bg-gradient-to-br from-sky-500/20 via-blue-500/15 to-indigo-500/25 text-sky-700 dark:text-sky-300',
        className,
      )}
      aria-label={`${name || 'User'} (${g} avatar)`}
    >
      {isFemale ? (
        <svg viewBox="0 0 40 40" className="h-[88%] w-[88%]" fill="none" aria-hidden="true">
          {/* Long hair silhouette */}
          <path
            d="M11 21c0-6.5 4-11 9-11s9 4.5 9 11v6.5c0 1.2-.8 2-2 2H13c-1.2 0-2-.8-2-2V21Z"
            fill="currentColor"
            fillOpacity="0.28"
          />
          {/* Face */}
          <circle cx="20" cy="18" r="5.5" fill="currentColor" fillOpacity="0.88" />
          {/* Hair fringe */}
          <path
            d="M14.5 17.2c1-3 3.2-4.6 5.5-4.6 2.5 0 4.6 1.5 5.5 4.5-1.7-1.1-3.5-1.6-5.5-1.6-2 0-3.8.5-5.5 1.7Z"
            fill="currentColor"
          />
          {/* Shoulders */}
          <path
            d="M10.5 34.5c1.3-4.6 4.9-7 9.5-7s8.2 2.4 9.5 7"
            fill="currentColor"
            fillOpacity="0.85"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 40 40" className="h-[88%] w-[88%]" fill="none" aria-hidden="true">
          {/* Short hair */}
          <path
            d="M14 16.5c0-4 2.7-6.5 6-6.5s6 2.5 6 6.5c-1.6-1-3.7-1.5-6-1.5s-4.4.5-6 1.5Z"
            fill="currentColor"
          />
          {/* Face */}
          <circle cx="20" cy="18" r="5.5" fill="currentColor" fillOpacity="0.88" />
          {/* Broad shoulders */}
          <path
            d="M9.5 34.5c1.5-4.8 5.2-7.3 10.5-7.3s9 2.5 10.5 7.3"
            fill="currentColor"
            fillOpacity="0.85"
          />
        </svg>
      )}
    </div>
  );
}
