import { withUser } from '@/lib/api';
import { prisma } from '@/lib/db';

export async function GET() {
  return withUser(async (userId) => {
    const [alerts, watchlist, decisions] = await Promise.all([
      prisma.alert.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 30 }),
      prisma.watchlistItem.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      prisma.decisionLog.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50, include: { recommendation: true } }),
    ]);
    return { alerts, watchlist, decisions };
  });
}
