import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { generateRecommendations, downsideScenario } from '@/lib/recommendations';

// GET: regenerate live recommendations (also returns a -20% downside scenario).
export async function GET() {
  return withUser(async (userId) => {
    const { analytics, recommendations } = await generateRecommendations(userId);
    const scenario = downsideScenario(analytics, -0.2);
    return { recommendations, scenario, asOf: analytics.asOf };
  });
}

// POST: act on a recommendation (accept / dismiss / execute) — logged to DecisionLog.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const b = await req.json().catch(() => ({}));

  // Persist a generated recommendation snapshot, then record the decision.
  const rec = await prisma.recommendation.create({
    data: {
      userId: user.id,
      category: b.category ?? 'REBALANCE',
      action: b.action ?? 'HOLD',
      title: b.title ?? 'Recommendation',
      instrumentId: b.instrumentId ?? null,
      rationale: JSON.stringify(b.rationale ?? {}),
      score: b.score ?? 0,
      confidence: b.confidence ?? 'MEDIUM',
      riskWarning: b.riskWarning ?? null,
      considerations: b.considerations ? JSON.stringify(b.considerations) : null,
      status: b.decision === 'accepted' ? 'accepted' : b.decision === 'executed' ? 'executed' : 'dismissed',
    },
  });
  await prisma.decisionLog.create({
    data: {
      userId: user.id,
      recommendationId: rec.id,
      event: (b.decision ?? 'dismissed').toUpperCase(),
      summary: b.title ?? 'Recommendation',
      context: JSON.stringify({ rationale: b.rationale, considerations: b.considerations }),
    },
  });
  return NextResponse.json({ ok: true, recommendationId: rec.id });
}
