import { db } from '@/lib/db/dexie';
import { useUiStore } from '@/lib/stores/ui-store';
import type { OutboxOp } from '@/lib/types';

export async function enqueueOp(
  type: OutboxOp['type'],
  payload: Record<string, unknown>,
  id = crypto.randomUUID(),
): Promise<string> {
  await db.outbox.add({
    id,
    type,
    payload,
    created_at: new Date().toISOString(),
    attempts: 0,
    status: 'pending',
  });

  const count = await db.outbox.where('status').equals('pending').count();
  useUiStore.getState().setSyncStatus(navigator.onLine ? 'pending' : 'offline', count);

  if (navigator.onLine) {
    void flushOutbox();
  }
  return id;
}

let flushing = false;

export async function flushOutbox(): Promise<void> {
  if (flushing || !navigator.onLine) return;
  const pending = await db.outbox.where('status').equals('pending').limit(50).toArray();
  if (pending.length === 0) {
    useUiStore.getState().setSyncStatus('synced', 0);
    return;
  }

  flushing = true;
  useUiStore.getState().setSyncStatus('syncing', pending.length);

  try {
    const res = await fetch('/api/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ops: pending }),
    });

    if (!res.ok) throw new Error(`Sync HTTP ${res.status}`);
    const data = (await res.json()) as {
      serverTime?: string;
      results: { id: string; ok: boolean; error?: string }[];
    };

    if (data.serverTime) {
      const skewMs = Date.now() - new Date(data.serverTime).getTime();
      await db.meta.put({ key: 'clockSkewMs', value: skewMs });
    }

    for (const r of data.results) {
      const op = pending.find((p) => p.id === r.id);
      if (!op || op.seq === undefined) continue;
      if (r.ok) {
        await db.outbox.delete(op.seq);
      } else {
        const attempts = op.attempts + 1;
        await db.outbox.update(op.seq, {
          attempts,
          status: attempts >= 10 ? 'error' : 'pending',
          last_error: r.error,
        });
      }
    }

    const remaining = await db.outbox.where('status').equals('pending').count();
    const errors = await db.outbox.where('status').equals('error').count();
    useUiStore
      .getState()
      .setSyncStatus(errors > 0 ? 'error' : remaining > 0 ? 'pending' : 'synced', remaining);
    useUiStore.getState().setLastSyncedAt(new Date().toISOString());
    if (remaining === 0) {
      void pullDeltas();
    }
  } catch (err) {
    console.warn('Outbox flush deferred:', err);
    const remaining = await db.outbox.where('status').equals('pending').count();
    useUiStore.getState().setSyncStatus(navigator.onLine ? 'pending' : 'offline', remaining);
  } finally {
    flushing = false;
  }
}

let pulling = false;

export async function pullDeltas(): Promise<void> {
  if (pulling || !navigator.onLine) return;
  pulling = true;
  try {
    const lastMeta = await db.meta.get('lastPullAt');
    const since = (lastMeta?.value as string | undefined) || '1970-01-01T00:00:00.000Z';
    const res = await fetch(`/api/sync/pull?since=${encodeURIComponent(since)}`);
    if (!res.ok) return;
    const data = (await res.json()) as {
      serverTime: string;
      demoMode?: boolean;
      tables: Record<string, unknown[]>;
    };

    if (!data.demoMode && data.tables) {
      const t = data.tables;
      if (t.workplaces?.length) await db.workplaces.bulkPut(t.workplaces as never[]);
      if (t.profiles?.length) await db.profiles.bulkPut(t.profiles as never[]);
      if (t.workplace_members?.length) await db.workplace_members.bulkPut(t.workplace_members as never[]);
      if (t.workplace_managers?.length) await db.workplace_managers.bulkPut(t.workplace_managers as never[]);
      if (t.groups?.length) await db.groups.bulkPut(t.groups as never[]);
      if (t.roster_templates?.length) await db.roster_templates.bulkPut(t.roster_templates as never[]);
      if (t.shifts?.length) await db.shifts.bulkPut(t.shifts as never[]);
      if (t.attendance?.length) await db.attendance.bulkPut(t.attendance as never[]);
      if (t.tasks?.length) await db.tasks.bulkPut(t.tasks as never[]);
      if (t.notifications?.length) await db.notifications.bulkPut(t.notifications as never[]);
      if (t.pay_rates?.length) await db.pay_rates.bulkPut(t.pay_rates as never[]);
      if (t.billing_rates?.length) await db.billing_rates.bulkPut(t.billing_rates as never[]);
      if (t.pay_runs?.length) await db.pay_runs.bulkPut(t.pay_runs as never[]);
      if (t.pay_items?.length) await db.pay_items.bulkPut(t.pay_items as never[]);
      if (t.payment_requests?.length) await db.payment_requests.bulkPut(t.payment_requests as never[]);
      if (t.report_exports?.length) await db.report_exports.bulkPut(t.report_exports as never[]);
    }

    await db.meta.put({ key: 'lastPullAt', value: data.serverTime });
    useUiStore.getState().setLastSyncedAt(data.serverTime);
  } catch (err) {
    console.warn('Delta pull deferred:', err);
  } finally {
    pulling = false;
  }
}

export async function syncAll(): Promise<void> {
  await flushOutbox();
  await pullDeltas();
}
