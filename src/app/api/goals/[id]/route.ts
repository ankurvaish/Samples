import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const item = await prisma.goal.findFirst({ where: { id: params.id, userId: user.id } });
  if (!item) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await prisma.goal.delete({ where: { id: item.id } });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const item = await prisma.goal.findFirst({ where: { id: params.id, userId: user.id } });
  if (!item) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const goal = await prisma.goal.update({
    where: { id: item.id },
    data: {
      targetAmount: b.targetAmount ?? undefined,
      currentAmount: b.currentAmount ?? undefined,
      monthlyContribution: b.monthlyContribution ?? undefined,
      expectedReturn: b.expectedReturn ?? undefined,
      targetDate: b.targetDate ? new Date(b.targetDate) : undefined,
    },
  });
  return NextResponse.json({ goal });
}
