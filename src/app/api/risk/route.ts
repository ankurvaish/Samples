import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { targetForAppetite } from '@/lib/recommendations';

export async function GET() {
  return withUser(async (userId) => {
    let profile = await prisma.riskProfile.findUnique({ where: { userId } });
    if (!profile) profile = await prisma.riskProfile.create({ data: { userId } });
    return { profile };
  });
}

export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const target = b.targetAllocation
    ? JSON.stringify(b.targetAllocation)
    : b.appetite
    ? JSON.stringify(targetForAppetite(b.appetite))
    : undefined;
  const profile = await prisma.riskProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      appetite: b.appetite ?? 'BALANCED',
      horizon: b.horizon ?? 'LONG',
      maxSinglePosition: b.maxSinglePosition ?? 10,
      maxSectorExposure: b.maxSectorExposure ?? 30,
      liquidityNeedMonths: b.liquidityNeedMonths ?? 6,
      targetAllocation: target,
    },
    update: {
      appetite: b.appetite ?? undefined,
      horizon: b.horizon ?? undefined,
      maxSinglePosition: b.maxSinglePosition ?? undefined,
      maxSectorExposure: b.maxSectorExposure ?? undefined,
      liquidityNeedMonths: b.liquidityNeedMonths ?? undefined,
      targetAllocation: target,
    },
  });
  return NextResponse.json({ profile });
}
