import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withUser } from '@/lib/api';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { projectGoal, goalProbability } from '@/lib/finance';

export async function GET() {
  return withUser(async (userId) => {
    const [goals, profile] = await Promise.all([
      prisma.goal.findMany({ where: { userId }, orderBy: { priority: 'asc' } }),
      prisma.riskProfile.findUnique({ where: { userId } }),
    ]);
    let sigma = 0.12;
    if (profile?.marketAssumptions) {
      try {
        const m = JSON.parse(profile.marketAssumptions);
        if (m.volatility) sigma = m.volatility / 100;
      } catch {}
    }
    const enriched = goals.map((g) => {
      const years = Math.max(0, (new Date(g.targetDate).getTime() - Date.now()) / (365 * 24 * 3600 * 1000));
      const projected = projectGoal(g.currentAmount, g.monthlyContribution, g.expectedReturn / 100, years);
      const probability = goalProbability(g.currentAmount, g.monthlyContribution, g.expectedReturn / 100, sigma, years, g.targetAmount);
      return { ...g, years, projected, probability, onTrack: projected >= g.targetAmount * 0.95 };
    });
    return { goals: enriched };
  });
}

const schema = z.object({
  name: z.string().min(1),
  kind: z.string().default('CUSTOM'),
  targetAmount: z.number().positive(),
  targetDate: z.string(),
  currentAmount: z.number().nonnegative().default(0),
  monthlyContribution: z.number().nonnegative().default(0),
  expectedReturn: z.number().default(10),
  inflationRate: z.number().default(6),
  priority: z.number().int().default(3),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  const d = parsed.data;
  const goal = await prisma.goal.create({
    data: { userId: user.id, ...d, targetDate: new Date(d.targetDate) },
  });
  return NextResponse.json({ goal });
}
