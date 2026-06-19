import { withUser } from '@/lib/api';
import { computePortfolio } from '@/lib/portfolio';

export async function GET() {
  return withUser((userId) => computePortfolio(userId));
}
