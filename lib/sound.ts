'use client';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type AlertTone = 'normal' | 'urgent' | 'success' | 'error';

/**
 * Plays a crisp synthesized chime using the Web Audio API (no external audio files needed).
 */
export function playAlertSound(tone: AlertTone = 'normal') {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(tone === 'urgent' ? [120, 60, 120] : 40);
    }

    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes: { freq: number; start: number; dur: number; type: OscillatorType }[] =
      tone === 'urgent'
        ? [
            { freq: 880, start: 0, dur: 0.11, type: 'triangle' },
            { freq: 1174.66, start: 0.13, dur: 0.14, type: 'triangle' },
            { freq: 880, start: 0.29, dur: 0.14, type: 'triangle' },
          ]
        : tone === 'success'
          ? [
              { freq: 587.33, start: 0, dur: 0.09, type: 'sine' },
              { freq: 880, start: 0.09, dur: 0.16, type: 'sine' },
            ]
          : tone === 'error'
            ? [
                { freq: 330, start: 0, dur: 0.12, type: 'sawtooth' },
                { freq: 246.94, start: 0.13, dur: 0.16, type: 'sawtooth' },
              ]
            : [
                { freq: 659.25, start: 0, dur: 0.1, type: 'sine' },
                { freq: 987.77, start: 0.11, dur: 0.15, type: 'sine' },
              ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.14, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {
    // Ignore audio context errors when autoplay is restricted
  }
}
