import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withUser } from '@/lib/api';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  return withUser(async (userId) => {
    const expenses = await prisma.expense.findMany({
      where: { userId },
      orderBy: { spentAt: 'desc' },
      take: 200,
    });
    // this-month summary + by-category breakdown
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonth = expenses.filter((e) => new Date(e.spentAt) >= monthStart);
    const byCategory: Record<string, number> = {};
    for (const e of thisMonth) byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;
    return {
      expenses,
      thisMonthTotal: thisMonth.reduce((s, e) => s + e.amount, 0),
      byCategory: Object.entries(byCategory)
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount),
    };
  });
}

const schema = z.object({
  category: z.string().min(1),
  description: z.string().optional(),
  amount: z.number().positive(),
  spentAt: z.string().optional(),
  recurring: z.boolean().optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  const d = parsed.data;
  const expense = await prisma.expense.create({
    data: {
      userId: user.id,
      category: d.category.toUpperCase(),
      description: d.description,
      amount: d.amount,
      spentAt: d.spentAt ? new Date(d.spentAt) : new Date(),
      recurring: d.recurring ?? false,
    },
  });
  return NextResponse.json({ expense });
}
