import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from '@/lib/auth/session';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

const PushSchema = z.object({
  ops: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      payload: z.record(z.string(), z.unknown()),
      created_at: z.string(),
    }),
  ),
});

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const parsed = PushSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid sync batch' }, { status: 400 });
  }

  const results: { id: string; ok: boolean; error?: string }[] = [];

  if (isAdminConfigured()) {
    const admin = supabaseAdmin();
    await admin
      .from('organizations')
      .upsert({ id: session.orgId, name: 'ShiftPlan Operations' }, { onConflict: 'id' });

    for (const op of parsed.data.ops) {
      try {
        if (op.type === 'workplace.upsert') {
          const p = op.payload;
          await admin
            .from('workplaces')
            .upsert({ ...p, org_id: session.orgId }, { onConflict: 'id' });
        } else if (op.type === 'workplace.delete') {
          if (session.role === 'supervisor') {
            const { id } = op.payload as { id: string };
            await admin.from('workplaces').delete().eq('id', id).eq('org_id', session.orgId);
          }
        } else if (op.type === 'group.upsert') {
          const p = op.payload;
          await admin
            .from('groups')
            .upsert({ ...p, org_id: session.orgId }, { onConflict: 'id' });
        } else if (op.type === 'group.delete') {
          if (session.role === 'supervisor') {
            const { id } = op.payload as { id: string };
            await admin.from('groups').delete().eq('id', id).eq('org_id', session.orgId);
          }
        } else if (op.type === 'profile.delete') {
          if (session.role === 'supervisor') {
            const { id } = op.payload as { id: string };
            await admin.from('pin_credentials').delete().eq('user_id', id);
            await admin
              .from('profiles')
              .delete()
              .eq('id', id)
              .eq('org_id', session.orgId)
              .neq('role', 'supervisor');
          }
        } else if (op.type === 'workplace_member.upsert') {
          const { workplace_id, user_id } = op.payload as { workplace_id: string; user_id: string };
          await admin
            .from('workplace_members')
            .upsert({ workplace_id, user_id }, { onConflict: 'workplace_id,user_id' });
        } else if (op.type === 'shift.upsert') {
          const p = op.payload;
          await admin
            .from('shifts')
            .upsert({ ...p, org_id: session.orgId }, { onConflict: 'id' });
        } else if (op.type === 'shift.delete') {
          const { id } = op.payload as { id: string };
          await admin.from('shifts').delete().eq('id', id).eq('org_id', session.orgId);
        } else if (op.type === 'task.upsert' || op.type === 'task.create') {
          const p = op.payload;
          await admin
            .from('tasks')
            .upsert({ ...p, org_id: session.orgId }, { onConflict: 'id' });
        } else if (op.type === 'task.delete') {
          const { id } = op.payload as { id: string };
          await admin.from('tasks').delete().eq('id', id).eq('org_id', session.orgId);
        } else if (op.type === 'profile.update') {
          const { id, ...rest } = op.payload as { id: string; [k: string]: unknown };
          await admin.from('profiles').update(rest).eq('id', id).eq('org_id', session.orgId);
        } else if (op.type === 'attendance.update') {
          const { id, ...rest } = op.payload as { id: string; [k: string]: unknown };
          await admin.from('attendance').update(rest).eq('id', id).eq('org_id', session.orgId);
        } else if (op.type === 'pay_item.upsert') {
          const p = op.payload;
          await admin
            .from('pay_items')
            .upsert({ ...p, org_id: session.orgId }, { onConflict: 'id' });
        } else if (op.type === 'payment_request.upsert') {
          const p = op.payload;
          await admin
            .from('payment_requests')
            .upsert({ ...p, org_id: session.orgId }, { onConflict: 'id' });
        } else if (op.type === 'task.move') {
          const { taskId, status, position, completedAt } = op.payload as {
            taskId: string;
            status: string;
            position: number;
            completedAt?: string | null;
          };
          await admin
            .from('tasks')
            .update({ status, position, completed_at: completedAt ?? null })
            .eq('id', taskId)
            .eq('org_id', session.orgId);
        } else if (op.type === 'notification.read') {
          const { notificationId } = op.payload as { notificationId: string };
          await admin
            .from('notification_recipients')
            .update({ read_at: op.created_at })
            .eq('notification_id', notificationId)
            .eq('user_id', session.userId);
        } else if (op.type === 'notification.ack') {
          const { notificationId } = op.payload as { notificationId: string };
          await admin
            .from('notification_recipients')
            .update({ acknowledged_at: op.created_at, read_at: op.created_at })
            .eq('notification_id', notificationId)
            .eq('user_id', session.userId);
        }
        results.push({ id: op.id, ok: true });
      } catch (e) {
        results.push({ id: op.id, ok: false, error: (e as Error).message });
      }
    }
  } else {
    for (const op of parsed.data.ops) {
      results.push({ id: op.id, ok: true });
    }
  }

  return NextResponse.json({
    serverTime: new Date().toISOString(),
    results,
  });
}
