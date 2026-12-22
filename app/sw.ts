/// <reference lib="webworker" />
import { defaultCache } from '@serwist/next/worker';
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { Serwist, NetworkFirst, CacheFirst, ExpirationPlugin } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  precacheOptions: {
    ignoreURLParametersMatching: [/.*/],
  },
  runtimeCaching: [
    {
      matcher: ({ url }) => url.pathname.startsWith('/_next/static/'),
      handler: new CacheFirst({
        cacheName: 'next-static-assets',
        plugins: [
          new ExpirationPlugin({
            maxEntries: 250,
            maxAgeSeconds: 30 * 24 * 60 * 60,
          }),
        ],
      }),
    },
    {
      matcher: ({ request }) => request.mode === 'navigate',
      handler: new NetworkFirst({
        cacheName: 'app-pages',
        networkTimeoutSeconds: 3,
        matchOptions: {
          ignoreSearch: true,
        },
        plugins: [
          new ExpirationPlugin({
            maxEntries: 64,
            maxAgeSeconds: 14 * 24 * 60 * 60,
          }),
        ],
      }),
    },
    {
      matcher: ({ url }) =>
        url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/storage/'),
      handler: new CacheFirst({
        cacheName: 'sb-storage',
        plugins: [
          new ExpirationPlugin({
            maxEntries: 300,
            maxAgeSeconds: 30 * 24 * 60 * 60,
          }),
        ],
      }),
    },
    {
      matcher: ({ url }) => url.pathname.startsWith('/api/'),
      handler: new NetworkFirst({
        cacheName: 'api-cache',
        networkTimeoutSeconds: 4,
      }),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: '/~offline',
        matcher: ({ request }) => request.destination === 'document',
      },
    ],
  },
});

serwist.addEventListeners();

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Handle Web Push / FCM data payloads consistently on iOS + Android lock screen
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload: Record<string, unknown> = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { data: { title: 'ShiftPilot', body: event.data.text() } };
  }
  const d = (payload.data as Record<string, string> | undefined) ?? {};
  const title = d.title ?? 'ShiftPilot';
  const body = d.body ?? '';
  const url = d.url ?? '/notifications';
  const priority = d.priority ?? 'normal';
  const image = d.image || '/icons/notif-banner.png';

  const notifOptions = {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-72.png',
    image,
    tag: d.tag ?? 'shiftpilot-notice',
    renotify: true,
    vibrate: priority === 'urgent' ? [200, 80, 200] : [100],
    data: { url },
    requireInteraction: priority === 'urgent',
    actions: [{ action: 'open', title: 'Open ShiftPilot' }],
  } as NotificationOptions;

  event.waitUntil(self.registration.showNotification(title, notifOptions));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data?.url as string | undefined) ?? '/notifications';
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const client = all.find((w) => 'focus' in w);
      if (client) {
        await client.focus();
        if ('navigate' in client) {
          await (client as WindowClient).navigate(url);
        }
      } else {
        await self.clients.openWindow(url);
      }
    })(),
  );
});
