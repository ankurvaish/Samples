import { withUser } from '@/lib/api';
import { computeMonthly } from '@/lib/analyticsMonthly';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const months = Math.min(24, Math.max(3, parseInt(url.searchParams.get('months') || '12', 10)));
  return withUser((userId) => computeMonthly(userId, months));
}
