import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { listAdapters } from '@/lib/ingestion/registry';

export async function GET() {
  return withUser(async (userId) => {
    const sources = await prisma.dataSource.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
    return { sources, available: listAdapters() };
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (!b.adapter || !b.name) return NextResponse.json({ error: 'name and adapter required' }, { status: 400 });
  const source = await prisma.dataSource.create({
    data: { userId: user.id, name: b.name, type: b.type || 'BROKER', adapter: b.adapter, status: 'active', config: b.config ? JSON.stringify(b.config) : null },
  });
  return NextResponse.json({ source });
}
