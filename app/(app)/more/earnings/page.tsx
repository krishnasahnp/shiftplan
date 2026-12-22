'use client';
import * as React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PoundSterling, CheckCircle2, Calendar, Clock } from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { useClientSession } from '@/lib/auth/use-session';
import { formatHM } from '@/lib/time';
import { AppHeader } from '@/components/app/AppHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

import type { PayItem } from '@/lib/types';

export default function EarningsPage() {
  const { session } = useClientSession();
  const payItems = useLiveQuery(
    () => (session ? db.pay_items.where('user_id').equals(session.userId).toArray() : Promise.resolve([] as PayItem[])),
    [session?.userId],
  ) ?? [];

  if (!session) return null;

  const totalNet = payItems.reduce((acc, i) => acc + i.net, 0);

  return (
    <div>
      <AppHeader title="My Earnings" subtitle="Payslips & pay status" backHref="/more" />

      <div className="space-y-4 p-4">
        <Card className="bg-primary text-primary-foreground border-0">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-white/75">
                Current Period Net
              </p>
              <p className="text-3xl font-bold tabular-nums">£{totalNet.toFixed(2)}</p>
            </div>
            <PoundSterling className="h-8 w-8 text-white/75" />
          </CardContent>
        </Card>

        {payItems.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No payslips yet.</p>
        ) : (
          payItems.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-base font-bold tabular-nums">£{item.net.toFixed(2)}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {formatHM(item.minutes_worked)} worked · Gross £{item.gross.toFixed(2)}
                    </p>
                  </div>
                  <Badge
                    variant={
                      item.status === 'paid'
                        ? 'success'
                        : item.status === 'scheduled'
                          ? 'soft'
                          : 'warning'
                    }
                  >
                    {item.status === 'paid' ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : item.status === 'scheduled' ? (
                      <Calendar className="h-3 w-3" />
                    ) : (
                      <Clock className="h-3 w-3" />
                    )}
                    {item.status}
                  </Badge>
                </div>
                {item.pay_date ? (
                  <p className="text-xs font-semibold text-primary">
                    Scheduled for {item.pay_date}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
