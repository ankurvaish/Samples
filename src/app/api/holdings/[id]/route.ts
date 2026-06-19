import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const holding = await prisma.holding.findFirst({ where: { id: params.id, userId: user.id } });
  if (!holding) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await prisma.holding.delete({ where: { id: holding.id } });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const holding = await prisma.holding.findFirst({ where: { id: params.id, userId: user.id } });
  if (!holding) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const updated = await prisma.holding.update({
    where: { id: holding.id },
    data: {
      quantity: body.quantity ?? undefined,
      avgCost: body.avgCost ?? undefined,
      currentPrice: body.currentPrice ?? undefined,
    },
  });
  return NextResponse.json({ holding: updated });
}
