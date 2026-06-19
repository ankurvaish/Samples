// AI copilot. Answers portfolio questions grounded strictly in the user's data.
// If ANTHROPIC_API_KEY is set it uses Claude with a tightly-scoped context and
// guardrail system prompt; otherwise it falls back to a deterministic intent
// engine so the feature works offline. Either way the answer cites the portfolio
// facts used and separates facts / assumptions / recommendations.

import { prisma } from './db';
import { computePortfolio, type PortfolioAnalytics } from './portfolio';
import { generateRecommendations, downsideScenario } from './recommendations';
import { projectGoal } from './finance';

const DISCLOSURE =
  'This is decision support, not guaranteed financial advice. All figures are based on your imported data and stated assumptions.';

export interface CopilotAnswer {
  answer: string;
  citedFacts: string[];
  assumptions: string[];
  disclosure: string;
  source: 'llm' | 'rules';
}

function inr(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}
function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`;
}

/** Compact, factual context the model (or rules) reasons over. Never invented. */
async function buildContext(userId: string) {
  const [{ analytics, recommendations }, goals, riskProfile] = await Promise.all([
    generateRecommendations(userId),
    prisma.goal.findMany({ where: { userId } }),
    prisma.riskProfile.findUnique({ where: { userId } }),
  ]);
  return { analytics, recommendations, goals, riskProfile };
}

export async function askCopilot(userId: string, question: string): Promise<CopilotAnswer> {
  const ctx = await buildContext(userId);
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (apiKey) {
    try {
      return await answerWithLLM(question, ctx, apiKey);
    } catch {
      // fall through to rules if the API call fails
    }
  }
  return answerWithRules(question, ctx);
}

function factSheet(a: PortfolioAnalytics): string[] {
  const facts = [
    `Current portfolio value: ${inr(a.currentValue)} (invested ${inr(a.investedValue)}, P&L ${pct(a.totalPnLPct)}).`,
    `Net worth after liabilities ${inr(a.totalLiabilities)}: ${inr(a.netWorth)}.`,
    `Asset allocation: ${a.assetAllocation.map((s) => `${s.label} ${pct(s.pct)}`).join(', ')}.`,
    `Top position: ${a.concentration.topName} at ${pct(a.concentration.topWeight)}; top-5 weight ${pct(a.concentration.top5Weight)}.`,
    `Effective number of holdings (diversification): ${a.concentration.effectiveN.toFixed(1)}.`,
    a.performance.xirr != null ? `Portfolio XIRR: ${pct(a.performance.xirr)}.` : 'XIRR unavailable (need transaction history).',
    a.liquidity.cashRunwayMonths != null
      ? `Liquid runway: ${a.liquidity.cashRunwayMonths.toFixed(1)} months vs EMIs ${inr(a.liquidity.monthlyEmi)}/mo.`
      : `Liquid assets: ${inr(a.liquidity.liquidValue)}.`,
  ];
  return facts;
}

async function answerWithLLM(
  question: string,
  ctx: Awaited<ReturnType<typeof buildContext>>,
  apiKey: string
): Promise<CopilotAnswer> {
  const Anthropic = (await import('@anthropic-ai/sdk')).default;
  const client = new Anthropic({ apiKey });
  const facts = factSheet(ctx.analytics);
  const recLines = ctx.recommendations
    .slice(0, 8)
    .map((r) => `- [${r.action}/${r.confidence}] ${r.title} (score ${r.score.toFixed(0)})`);
  const goalLines = ctx.goals.map((g) => {
    const years = Math.max(0, (new Date(g.targetDate).getTime() - Date.now()) / (365 * 24 * 3600 * 1000));
    const proj = projectGoal(g.currentAmount, g.monthlyContribution, g.expectedReturn / 100, years);
    return `- ${g.name}: target ${inr(g.targetAmount)} by ${new Date(g.targetDate).getFullYear()}, projected ${inr(proj)}.`;
  });

  const system = `You are a portfolio decision-support copilot for a single user.
RULES:
- Use ONLY the PORTFOLIO DATA provided. Never invent numbers, holdings, prices or news.
- If the data does not contain the answer, say so plainly.
- Structure answers as: a direct answer, then "Facts used" (cite the data), then "Assumptions", then "What I'd consider".
- Separate facts from assumptions from recommendations. Recommendations are not guaranteed advice.
- Always keep a brief risk note. Be concise and mobile-friendly.`;

  const content = `PORTFOLIO DATA
Facts:
${facts.map((f) => '- ' + f).join('\n')}

Recommendations from the engine:
${recLines.join('\n') || '- none'}

Goals:
${goalLines.join('\n') || '- none'}

Risk profile: appetite ${ctx.riskProfile?.appetite || 'unset'}, horizon ${ctx.riskProfile?.horizon || 'unset'}.

USER QUESTION: ${question}`;

  const msg = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL || 'claude-fable-5',
    max_tokens: 900,
    system,
    messages: [{ role: 'user', content }],
  });
  const text = msg.content
    .filter((b) => b.type === 'text')
    .map((b) => (b as { text: string }).text)
    .join('\n');
  return {
    answer: text,
    citedFacts: facts,
    assumptions: [`Return assumptions per goal`, `Prices are last-known/imported values`],
    disclosure: DISCLOSURE,
    source: 'llm',
  };
}

function answerWithRules(question: string, ctx: Awaited<ReturnType<typeof buildContext>>): CopilotAnswer {
  const a = ctx.analytics;
  const q = question.toLowerCase();
  const facts = factSheet(a);
  let answer = '';
  const assumptions: string[] = ['Prices are last-known/imported values.'];

  const has = (...words: string[]) => words.some((w) => q.includes(w));

  if (has('20%', 'fall', 'crash', 'drop', 'down', 'correction')) {
    const s = downsideScenario(a, -0.2);
    answer =
      `If equity falls 20%, your portfolio would move from ${inr(s.portfolioBefore)} to about ${inr(s.portfolioAfter)} ` +
      `(a ${inr(Math.abs(s.loss))} drawdown), and net worth from ${inr(s.netWorthBefore)} to ${inr(s.netWorthAfter)}. ` +
      `Debt/cash sleeves cushion the fall. This is a uniform-shock estimate, not a forecast.`;
    assumptions.push('Shock applied only to equity/hybrid exposure; debt unchanged.');
  } else if (has('goal', 'track', 'retire', 'on track')) {
    if (!ctx.goals.length) {
      answer = 'No goals are set up yet. Add a goal with a target amount and date to see projections.';
    } else {
      const lines = ctx.goals.map((g) => {
        const years = Math.max(0, (new Date(g.targetDate).getTime() - Date.now()) / (365 * 24 * 3600 * 1000));
        const proj = projectGoal(g.currentAmount, g.monthlyContribution, g.expectedReturn / 100, years);
        const ok = proj >= g.targetAmount * 0.95;
        return `• ${g.name}: projected ${inr(proj)} vs target ${inr(g.targetAmount)} — ${ok ? 'on track' : 'short, increase contributions or extend horizon'}.`;
      });
      answer = `Goal status:\n${lines.join('\n')}`;
      assumptions.push('Projections use each goal’s assumed return and current monthly contribution.');
    }
  } else if (has('overexpos', 'concentrat', 'too much', 'risk of')) {
    const top = a.positions[0];
    const sec = a.sectorAllocation[0];
    answer =
      `Largest concentrations: ${top?.name} is ${pct(top?.weight || 0)} of the portfolio, and your biggest sector is ` +
      `${sec?.label} at ${pct(sec?.pct || 0)}. Effective holdings count is ${a.concentration.effectiveN.toFixed(1)} ` +
      `(higher = more diversified).`;
  } else if (has('rebalance', 'allocation', 'adjust')) {
    const rebal = ctx.recommendations.filter((r) => r.category === 'REBALANCE' || r.category === 'REDUCE_CONCENTRATION');
    answer = rebal.length
      ? `Rebalancing ideas:\n${rebal.map((r) => `• ${r.title} — ${r.rationale.recommendation}`).join('\n')}`
      : 'Your allocation is within tolerance of the target — no rebalancing needed right now.';
  } else if (has('risky', 'weak', 'underperform', 'losing')) {
    const weak = a.positions.filter((p) => p.pnlPct < -0.1);
    answer = weak.length
      ? `Holdings under water:\n${weak.map((p) => `• ${p.name}: ${pct(p.pnlPct)} (${inr(p.pnl)}), ${pct(p.weight)} of portfolio`).join('\n')}`
      : 'No holding is down more than 10% versus cost right now.';
  } else if (has('trade', 'buy', 'sell', 'should i', 'consider')) {
    const top = ctx.recommendations.slice(0, 5);
    answer = top.length
      ? `Top decision-support ideas (not guaranteed advice):\n${top.map((r) => `• [${r.confidence}] ${r.title}`).join('\n')}`
      : 'No actionable ideas surfaced — your portfolio looks balanced against your settings.';
  } else if (has('liabilit', 'loan', 'emi', 'debt')) {
    answer =
      `You owe ${inr(a.liabilities.totalOutstanding)} across ${a.liabilities.items.length} liabilities at a weighted ` +
      `${a.liabilities.weightedRate.toFixed(1)}% rate, costing ${inr(a.liabilities.monthlyEmi)}/mo in EMIs. ` +
      `These reduce net worth to ${inr(a.netWorth)} and the EMIs compete with your goal contributions.`;
  } else {
    answer =
      `Here's a snapshot: value ${inr(a.currentValue)}, P&L ${pct(a.totalPnLPct)}, net worth ${inr(a.netWorth)}. ` +
      `Top position ${a.concentration.topName} (${pct(a.concentration.topWeight)}). ` +
      `Ask me about goals, overexposure, rebalancing, risky holdings, trades, a market fall, or liabilities.`;
  }

  return { answer, citedFacts: facts, assumptions, disclosure: DISCLOSURE, source: 'rules' };
}
