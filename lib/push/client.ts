'use client';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';
import { toast } from 'sonner';
import { playAlertSound } from '@/lib/sound';

function getFirebaseConfig() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const messagingSenderId = process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
  if (!apiKey || !projectId || !messagingSenderId || !appId) return null;
  return {
    apiKey,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    projectId,
    messagingSenderId,
    appId,
  };
}

export function detectPlatform(): 'ios' | 'android' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return 'ios';
  }
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export async function registerWebPush(): Promise<{
  ok: boolean;
  token?: string;
  reason?: string;
}> {
  if (typeof window === 'undefined') return { ok: false, reason: 'not-browser' };
  if (!window.isSecureContext) return { ok: false, reason: 'insecure-context' };
  if (!('Notification' in window)) return { ok: false, reason: 'unsupported' };

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    return { ok: false, reason: 'denied' };
  }

  const config = getFirebaseConfig();
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  if (!config || !vapidKey) {
    // Browser Notification permission granted even if FCM keys are not yet set
    return { ok: true };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported || !('serviceWorker' in navigator)) {
    return { ok: true };
  }

  try {
    const app = getApps().length > 0 ? getApp() : initializeApp(config);
    const messaging = getMessaging(app);
    const swReg = await navigator.serviceWorker.ready;
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });

    if (token) {
      await fetch('/api/push/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, platform: detectPlatform() }),
      }).catch(() => {});
    }

    onMessage(messaging, (payload) => {
      const title = payload.data?.title || payload.notification?.title || 'ShiftPlan';
      const body = payload.data?.body || payload.notification?.body || '';
      const priority = payload.data?.priority === 'urgent' ? 'urgent' : 'normal';
      playAlertSound(priority);
      if (priority === 'urgent') {
        toast.warning(title, { description: body });
      } else {
        toast.info(title, { description: body });
      }
      if (Notification.permission === 'granted' && swReg.showNotification) {
        swReg.showNotification(title, {
          body,
          icon: '/icons/icon-192.png',
          badge: '/icons/badge-72.png',
        });
      }
    });

    return { ok: true, token: token || undefined };
  } catch {
    return { ok: true };
  }
}
