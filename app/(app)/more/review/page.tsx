'use client';
import * as React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, X, MapPin, Camera, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import { useClientSession } from '@/lib/auth/use-session';
import { AppHeader } from '@/components/app/AppHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/app/EmptyState';

export default function AttendanceReviewPage() {
  const { session } = useClientSession();
  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];

  const flagged = attendance.filter((a) => a.status === 'flagged');

  const reviewItem = async (id: string, status: 'approved' | 'rejected') => {
    const patch = {
      status,
      reviewed_by: session?.userId ?? null,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await db.attendance.update(id, patch);
    void enqueueOp('attendance.update', { id, ...patch });
    toast.success(`Check-in ${status}`);
  };

  const bulkApprove = async () => {
    for (const item of flagged) {
      const patch = {
        status: 'approved' as const,
        reviewed_by: session?.userId ?? null,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await db.attendance.update(item.id, patch);
      void enqueueOp('attendance.update', { id: item.id, ...patch });
    }
    toast.success(`Approved ${flagged.length} check-ins`);
  };

  return (
    <div>
      <AppHeader
        title="Review Queue"
        subtitle={`${flagged.length} flagged check-ins`}
        backHref="/more"
        rightSlot={
          flagged.length > 0 ? (
            <Button size="sm" variant="soft" onClick={bulkApprove}>
              <CheckCheck className="h-4 w-4" />
              Approve all
            </Button>
          ) : null
        }
      />

      <div className="space-y-3 p-4">
        {flagged.length === 0 ? (
          <EmptyState
            icon={<Check className="h-6 w-6" />}
            title="All caught up"
            description="No flagged or photo check-ins waiting for review."
          />
        ) : (
          flagged.map((a) => {
            const member = profiles.find((p) => p.id === a.user_id);
            const wp = workplaces.find((w) => w.id === a.workplace_id);
            return (
              <Card key={a.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-base font-bold">{member?.full_name ?? 'Member'}</p>
                      <p className="text-xs text-muted-foreground">
                        {wp?.name ?? 'Workplace'} ·{' '}
                        {new Date(a.check_in_at).toLocaleString('en-GB', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                    </div>
                    <Badge variant="warning">
                      {a.check_in_method === 'photo' ? (
                        <Camera className="h-3 w-3" />
                      ) : (
                        <MapPin className="h-3 w-3" />
                      )}
                      {a.check_in_method}
                    </Badge>
                  </div>

                  {a.flag_reason ? (
                    <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                      {a.flag_reason}
                    </p>
                  ) : null}

                  <div className="grid grid-cols-2 gap-2.5">
                    <Button
                      variant="outline"
                      className="text-danger border-danger/30 hover:bg-danger/10"
                      onClick={() => reviewItem(a.id, 'rejected')}
                    >
                      <X className="h-4 w-4" />
                      Reject
                    </Button>
                    <Button
                      className="bg-emerald-600 hover:bg-emerald-700"
                      onClick={() => reviewItem(a.id, 'approved')}
                    >
                      <Check className="h-4 w-4" />
                      Approve
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
