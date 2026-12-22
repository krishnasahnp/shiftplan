import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/session';
import { calcPay, type EffectiveRate, type LateRule, type PaySegment } from '@/lib/pay';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session || session.role !== 'supervisor') {
    return NextResponse.json({ error: 'Forbidden: supervisor only' }, { status: 403 });
  }

  const body = (await req.json()) as {
    periodStart: string;
    periodEnd: string;
    includeFlagged?: boolean;
    lateRule?: LateRule;
    members: {
      userId: string;
      segments: PaySegment[];
      rates: EffectiveRate[];
    }[];
  };

  const items = body.members.map((m) => {
    const calc = calcPay(m.segments, m.rates, body.lateRule ?? { type: 'per_minute' }, {
      includeFlagged: body.includeFlagged ?? false,
    });
    return {
      id: crypto.randomUUID(),
      user_id: m.userId,
      minutes_worked: calc.minutes,
      late_minutes: calc.lateMinutes,
      breakdown: calc.breakdown,
      gross: calc.gross,
      late_deduction: calc.lateDeduction,
      adjustment: 0,
      adjustment_reason: null,
      net: calc.net,
      belowNmw: calc.belowNmw,
      status: 'unpaid' as const,
    };
  });

  return NextResponse.json({
    payRunId: crypto.randomUUID(),
    periodStart: body.periodStart,
    periodEnd: body.periodEnd,
    items,
  });
}
