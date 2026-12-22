import 'server-only';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

function getFirebaseAdminMessaging() {
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!b64) return null;
  if (getApps().length === 0) {
    const json = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
    initializeApp({ credential: cert(json) });
  }
  return getMessaging();
}

export async function sendPushMulticast(
  tokens: string[],
  payload: {
    id: string;
    title: string;
    body: string;
    url?: string;
    priority?: 'normal' | 'urgent';
  },
): Promise<{ sent: number; failed: number; invalidTokens: string[] }> {
  const messaging = getFirebaseAdminMessaging();
  if (!messaging || tokens.length === 0) {
    return { sent: 0, failed: 0, invalidTokens: [] };
  }

  let sent = 0;
  let failed = 0;
  const invalidTokens: string[] = [];

  for (let i = 0; i < tokens.length; i += 500) {
    const batch = tokens.slice(i, i + 500);
    const res = await messaging.sendEachForMulticast({
      tokens: batch,
      data: {
        title: payload.title,
        body: payload.body,
        url: payload.url ?? '/notifications',
        priority: payload.priority ?? 'normal',
        tag: payload.id,
      },
      android: {
        priority: payload.priority === 'urgent' ? 'high' : 'normal',
        notification: {
          title: payload.title,
          body: payload.body,
          channelId: payload.priority === 'urgent' ? 'shiftplan_urgent' : 'shiftplan_default',
        },
      },
      apns: {
        headers: {
          'apns-priority': payload.priority === 'urgent' ? '10' : '5',
        },
        payload: {
          aps: {
            alert: {
              title: payload.title,
              body: payload.body,
            },
            sound: 'default',
            badge: 1,
          },
        },
      },
      webpush: {
        headers: {
          Urgency: payload.priority === 'urgent' ? 'high' : 'normal',
          TTL: '86400',
        },
      },
    });
    res.responses.forEach((r, idx) => {
      if (r.success) {
        sent += 1;
      } else {
        failed += 1;
        if (r.error?.code === 'messaging/registration-token-not-registered') {
          invalidTokens.push(batch[idx]);
        }
      }
    });
  }

  return { sent, failed, invalidTokens };
}
