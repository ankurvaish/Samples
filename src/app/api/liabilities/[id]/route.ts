import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const item = await prisma.liability.findFirst({ where: { id: params.id, userId: user.id } });
  if (!item) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await prisma.liability.delete({ where: { id: item.id } });
  return NextResponse.json({ ok: true });
}
