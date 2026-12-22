# 05 — PWA, Offline & Native Feel

## 1. Web App Manifest (`app/manifest.ts`)

```ts
import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/?source=pwa',
    name: 'ShiftPilot',
    short_name: 'ShiftPilot',
    description: 'Rosters, attendance and payroll for your teams',
    start_url: '/dashboard?source=pwa',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone'],
    orientation: 'portrait',
    background_color: '#004aad',     // Android splash background
    theme_color: '#004aad',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Check in', url: '/checkin', icons: [{ src: '/icons/sc-checkin.png', sizes: '96x96' }] },
      { name: 'Roster', url: '/roster', icons: [{ src: '/icons/sc-roster.png', sizes: '96x96' }] },
    ],
    screenshots: [ /* 2–4 portrait 1080x2340 screenshots: enables richer Android install UI */ ],
  };
}
```

## 2. Root layout: viewport, iOS meta, splash

```ts
// app/layout.tsx
import { Urbanist } from 'next/font/google';
const urbanist = Urbanist({ subsets: ['latin'], variable: '--font-urbanist', display: 'swap' });

export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1220' },
  ],
};
export const metadata: Metadata = {
  applicationName: 'ShiftPilot',
  appleWebApp: { capable: true, title: 'ShiftPilot', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false, email: false, address: false },
  icons: { apple: '/icons/apple-touch-icon-180.png' },
  other: { 'mobile-web-app-capable': 'yes' },
};
```

Inject the generated `<link rel="apple-touch-startup-image" …>` tags (light + dark, all iPhone/iPad sizes) in `<head>` from a generated `splash-links.tsx`.

### Splash screen generation

```bash
# scripts/generate-pwa-assets.sh
npx pwa-asset-generator ./brand/splash-light.html ./public/splash \
  --splash-only --portrait-only --background "#004aad" --type png --quality 85 \
  --path-override /splash --scrape true
npx pwa-asset-generator ./brand/splash-dark.html ./public/splash \
  --splash-only --portrait-only --dark-mode --background "#0b1220" --type png --path-override /splash
npx pwa-asset-generator ./brand/icon.svg ./public/icons --icon-only --favicon --maskable --padding "12%"
```

- The splash HTML is a centred white logo mark + "ShiftPilot" wordmark in Urbanist 700 on the brand blue (light) or navy (dark).
- **In-app animated splash** (after the OS splash): a `<SplashOverlay>` shown on cold start while Dexie hydrates. It's the same visual as the static splash, so the handoff is seamless. Logo scales 0.9→1 and fades out in 350 ms. It hides as soon as `appReady` is true, and after 1.2 s at most.

## 3. Install prompts (Android + iOS)

`components/app/InstallPrompt.tsx` + a Zustand `installStore`:

| Platform | Detection | UX |
|---|---|---|
| Android/Chrome | Listen for `beforeinstallprompt`, `preventDefault()`, stash the event | Bottom sheet: app icon, "Install ShiftPilot for the best experience", benefits list, **Install** → `event.prompt()`; track `appinstalled` |
| iOS Safari | `/iPad|iPhone|iPod/.test(ua)` or (`MacIntel` + touch) and **not** `navigator.standalone` | Bottom sheet with an animated 3-step guide: tap **Share** (icon) → **Add to Home Screen** → **Add**. An arrow points to the Safari toolbar. |
| iOS in another browser (Chrome iOS, in-app browsers like Instagram/WhatsApp webview) | UA checks | "Open in Safari to install". Copy-link button. Since iOS 16.4 other browsers can add to the Home Screen too; show their share-menu path if detected. |
| Already installed | `matchMedia('(display-mode: standalone)').matches` | Never show |

Rules: show on the 2nd visit, or straight after login. On dismiss, snooze for 3 days. There's also a permanent "Install app" row in More. **On iOS, show the install sheet before the push permission step**, because push needs the Home Screen app.

## 4. Native-feel CSS & behaviour

```css
/* globals.css */
html, body { height: 100%; overscroll-behavior-y: none; }
body {
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;          /* no long-press menu */
  -webkit-user-select: none; user-select: none;
  touch-action: manipulation;            /* kills double-tap zoom */
  -webkit-text-size-adjust: 100%;
  font-family: var(--font-urbanist), system-ui, sans-serif;
}
input, textarea, [contenteditable="true"] {
  -webkit-user-select: text; user-select: text;
  font-size: 16px;                        /* prevents iOS focus zoom */
}
img { -webkit-user-drag: none; pointer-events: none; }
.safe-top { padding-top: env(safe-area-inset-top); }
.safe-bottom { padding-bottom: max(env(safe-area-inset-bottom), 12px); }
```

```ts
// components/app/NativeGuards.tsx (client, mounted once)
useEffect(() => {
  const prevent = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', prevent);            // iOS pinch
  document.addEventListener('gesturechange', prevent);
  document.addEventListener('contextmenu', (e) => { if (!isEditable(e.target)) e.preventDefault(); });
  document.addEventListener('copy', (e) => { if (!isEditable(e.target)) e.preventDefault(); });
  document.addEventListener('cut', (e) => { if (!isEditable(e.target)) e.preventDefault(); });
  const onTouchMove = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  let last = 0;                                                  // double-tap zoom guard
  document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - last < 300) e.preventDefault(); last = n; }, { passive: false });
}, []);
```

Other native touches:
- Page transitions: horizontal slide for push navigation, fade for tab switches (motion + `AnimatePresence`, keyed on pathname). Respect `prefers-reduced-motion`.
- Pull-to-refresh on lists (custom, because `overscroll-behavior: none` disables the browser one).
- Haptics: `navigator.vibrate` on Android for success/error. iOS has no web vibration, so use visual feedback.
- Sticky large-title header that collapses on scroll (iOS style). Blur backdrop (`backdrop-blur-xl bg-background/80`).
- Skeleton loaders, never spinners for full pages.
- Disable text selection everywhere except inputs. `cursor: default`.
- Status bar: `black-translucent` + safe-area padding, so the header colour runs under the notch.
- Keep the body from scrolling. Each screen scrolls its own container (`h-dvh overflow-y-auto`), which avoids iOS rubber-banding the whole shell.

## 5. Service worker (`app/sw.ts`) with Serwist

```ts
import { defaultCache } from '@serwist/next/worker';
import { Serwist, NetworkFirst, StaleWhileRevalidate, CacheFirst, ExpirationPlugin } from 'serwist';
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';

declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: any };

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,          // includes prerendered app shells
  skipWaiting: false,                           // prompt user to update
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    { matcher: ({ url }) => url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/storage/'),
      handler: new CacheFirst({ cacheName: 'sb-storage', plugins: [new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 30*86400 })] }) },
    { matcher: ({ url }) => url.hostname.includes('fonts.g'),
      handler: new CacheFirst({ cacheName: 'fonts' }) },
    { matcher: ({ url }) => url.pathname.startsWith('/api/'), handler: new NetworkFirst({ cacheName: 'api', networkTimeoutSeconds: 5 }) },
    ...defaultCache,
  ],
  fallbacks: { entries: [{ url: '/~offline', matcher: ({ request }) => request.destination === 'document' }] },
});
serwist.addEventListeners();

// FCM in the same SW (one scope)
const app = initializeApp({ /* public firebase config injected at build */ });
const messaging = getMessaging(app);
onBackgroundMessage(messaging, (payload) => {
  const d = payload.data ?? {};
  self.registration.showNotification(d.title ?? 'ShiftPilot', {
    body: d.body, icon: '/icons/icon-192.png', badge: '/icons/badge-72.png',
    tag: d.tag, data: { url: d.url ?? '/notifications' },
    requireInteraction: d.priority === 'urgent',
  });
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url ?? '/notifications';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = all.find((w) => 'focus' in w);
    if (c) { await c.focus(); (c as WindowClient).navigate(url); } else await self.clients.openWindow(url);
  })());
});
```

- Build: Serwist 9.4+ configurator mode (build the SW after `next build`, so prerendered routes are precached) or classic `withSerwist` with `next build --webpack`. Pick one in Phase 0 and record it in an ADR.
- **Update flow**: when a new SW is waiting, show a "New version available — Refresh" toast. On tap, `postMessage({type:'SKIP_WAITING'})` and reload.
- Client registration: `navigator.serviceWorker.register('/sw.js', { scope: '/' })`. Pass that registration to FCM `getToken({ serviceWorkerRegistration })`, so Firebase doesn't register its own `firebase-messaging-sw.js`.

## 6. Offline data architecture

```mermaid
flowchart TB
  UI[Screens] -->|useQuery| TQ[TanStack Query]
  TQ -->|queryFn: local first| DX[(Dexie tables)]
  SE[Sync Engine] -->|pull deltas| SB[(Supabase)]
  SE -->|writes| DX
  UI -->|mutations| OB[(Outbox)]
  OB --> SE
  SE -->|push batch, idempotent| API[/api/sync/push/]
  RT[Supabase Realtime] --> SE
```

### 6.1 Dexie schema

```ts
// lib/db/dexie.ts
export const db = new Dexie('shiftpilot') as Dexie & {...};
db.version(1).stores({
  meta: 'key',                                   // session snapshot, lastSync per table, applock verifier
  profiles: 'id, role, updated_at',
  workplaces: 'id, updated_at',
  workplace_members: '[workplace_id+user_id], user_id',
  shifts: 'id, [workplace_id+shift_date], [user_id+shift_date], updated_at',
  attendance: 'id, client_id, [user_id+check_in_at], [workplace_id+check_in_at], updated_at, _sync',
  tasks: 'id, [workplace_id+task_date], assignee_id, updated_at, _sync',
  notifications: 'id, created_at, read_at',
  groups: 'id', group_members: '[group_id+user_id]',
  pay_items: 'id, user_id, pay_run_id',          // supervisor gets all; member gets own
  outbox: '++seq, id, type, created_at, attempts, status',
  blobs: 'id',                                   // photos pending upload
});
```

Only data the user is allowed to see ever reaches the device, because pulls go through RLS. Money tables sync only for supervisors.

### 6.2 Pull (delta sync)
- For each table: `select * from T where updated_at > :lastSync order by updated_at limit 1000` (paged) → `bulkPut` → update `meta.lastSync[T]`.
- Soft-deleted rows arrive with `deleted_at`, and the client deletes them locally.
- Window: shifts/attendance for −60 days → +21 days (supervisor), so the device doesn't fill up. Older data is fetched on demand when online.
- Triggers: app start, `online` event, `visibilitychange → visible`, pull-to-refresh, Realtime change events (debounced 500 ms), and every 60 s while visible.

### 6.3 Push (outbox)
- Every mutation = `{ id: uuid (idempotency key), type: 'attendance.checkin' | 'attendance.checkout' | 'task.move' | 'task.create' | 'notification.read' | …, payload, created_at, attempts }`.
- Optimistic: write the local row with `_sync: 'pending'` → the UI shows a "Pending" chip.
- The engine sends batches of up to 50 to `/api/sync/push`. The server processes each op in order, idempotent on `id` (`on conflict (client_id) do nothing`), and returns per-op results.
- Photos: first upload the blob to Storage at a deterministic path (`…/{client_id}-in.webp`, `upsert: true`), then send the op with the path.
- Retry with exponential backoff (2 s → 5 min). After 10 failures, mark `status: 'error'` and surface it in More → Sync status (retry/discard; discarding attendance needs confirmation).
- Conflicts: **server wins** for reference data (workplaces, shifts). Tasks use last-write-wins on `updated_at`. Attendance is append-only, so there are no conflicts. Edits are supervisor-only and online.

### 6.4 Offline UX
- Top `OfflineBanner` (slides down): "You're offline — changes will sync automatically".
- `SyncChip` in the header: ✓ Synced · ↻ Syncing · ⏳ 3 pending · ⚠ Sync error.
- Actions that need the network (create member, send notification, run payroll, export report) are disabled offline, with a tooltip: "Requires connection".
- Composing a notification offline is allowed: it's queued and sent when online. The UI shows "Will send when online".

## 7. Storage persistence
Call `navigator.storage.persist()` after install/login, so the browser doesn't evict IndexedDB. Show storage usage in More → Settings → Offline data.

## 8. Device timezone & theme
- On start: `Intl.DateTimeFormat().resolvedOptions().timeZone` → saved to `profiles.timezone` when it changes.
- Theme: `next-themes` with `attribute="class"`, `defaultTheme="system"`, and the user's override persisted to the profile. Update `<meta name="theme-color">` when the theme changes, so the status bar matches.
