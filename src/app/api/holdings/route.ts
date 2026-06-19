import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withUser } from '@/lib/api';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  return withUser(async (userId) => {
    const holdings = await prisma.holding.findMany({
      where: { userId },
      include: { instrument: { include: { mutualFund: true } }, account: true },
      orderBy: { createdAt: 'desc' },
    });
    return { holdings };
  });
}

const schema = z.object({
  type: z.enum(['EQUITY', 'ETF', 'MUTUAL_FUND', 'BOND', 'CASH', 'OTHER']),
  name: z.string().min(1),
  symbol: z.string().optional(),
  isin: z.string().optional(),
  sector: z.string().optional(),
  marketCap: z.string().optional(),
  quantity: z.number().positive(),
  avgCost: z.number().nonnegative(),
  currentPrice: z.number().nonnegative().optional(),
  category: z.string().optional(),
  amc: z.string().optional(),
  isLiquid: z.boolean().optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message || 'Invalid input' }, { status: 400 });
  }
  const d = parsed.data;
  let inst = d.isin ? await prisma.instrument.findUnique({ where: { isin: d.isin } }) : null;
  if (!inst) {
    inst = await prisma.instrument.create({
      data: {
        type: d.type, name: d.name, symbol: d.symbol, isin: d.isin,
        sector: d.sector, marketCap: d.marketCap || 'NA',
      },
    });
  }
  if (d.type === 'MUTUAL_FUND') {
    await prisma.mutualFund.upsert({
      where: { instrumentId: inst.id },
      create: { instrumentId: inst.id, amc: d.amc, category: d.category },
      update: { amc: d.amc ?? undefined, category: d.category ?? undefined },
    });
  }
  if (d.currentPrice) {
    await prisma.price.create({ data: { instrumentId: inst.id, asOf: new Date(), price: d.currentPrice, source: 'manual' } }).catch(() => {});
  }
  const holding = await prisma.holding.create({
    data: {
      userId: user.id, instrumentId: inst.id, quantity: d.quantity, avgCost: d.avgCost,
      currentPrice: d.currentPrice, isLiquid: d.isLiquid ?? d.type === 'CASH',
    },
  });
  return NextResponse.json({ holding });
}
