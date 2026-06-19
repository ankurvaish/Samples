import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withUser } from '@/lib/api';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  return withUser(async (userId) => {
    const liabilities = await prisma.liability.findMany({ where: { userId }, orderBy: { outstanding: 'desc' } });
    return { liabilities };
  });
}

const schema = z.object({
  name: z.string().min(1),
  kind: z.string().min(1),
  principal: z.number().nonnegative().optional(),
  outstanding: z.number().nonnegative(),
  interestRate: z.number().nonnegative(),
  emiAmount: z.number().nonnegative().optional(),
  lender: z.string().optional(),
  tenureMonths: z.number().int().optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  const d = parsed.data;
  const liability = await prisma.liability.create({
    data: { userId: user.id, ...d, principal: d.principal ?? d.outstanding, emiAmount: d.emiAmount ?? 0 },
  });
  return NextResponse.json({ liability });
}
