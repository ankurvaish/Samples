import { withUser } from '@/lib/api';
import { computePortfolio } from '@/lib/portfolio';
import { downsideScenario } from '@/lib/recommendations';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const shock = parseFloat(url.searchParams.get('shock') || '-0.2');
  return withUser(async (userId) => {
    const analytics = await computePortfolio(userId);
    return downsideScenario(analytics, shock);
  });
}
