// Recommendation engine. Turns computed analytics + risk profile + goals into
// decision-support recommendations. Every recommendation separates FACTS (from
// portfolio data), ASSUMPTIONS (market/user inputs), the RECOMMENDATION itself,
// and RISKS. It carries a confidence level and tax/exit-load/liquidity flags.
//
// Design principles:
//  - Alpha-seeking but risk-controlled: flag overexposure & weak holdings, but
//    require meaningful thresholds so we don't suggest churn on noise.
//  - Never present as guaranteed advice; risk warnings attached.

import { prisma } from './db';
import { computePortfolio, type PortfolioAnalytics } from './portfolio';
import { projectGoal, stressValue } from './finance';

export interface Rationale {
  facts: string[];
  assumptions: string[];
  recommendation: string;
  risks: string[];
}

export interface Considerations {
  tax?: string;
  exitLoad?: string;
  liquidity?: string;
}

export interface GeneratedRecommendation {
  category: string;
  action: 'BUY' | 'SELL' | 'HOLD' | 'SWITCH' | 'TRIM' | 'ADD';
  title: string;
  instrumentId?: string;
  rationale: Rationale;
  score: number; // 0..100 priority
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  riskWarning: string;
  considerations: Considerations;
}

const DEFAULT_TARGET: Record<string, number> = {
  Equity: 60,
  Debt: 25,
  Cash: 10,
  Hybrid: 0,
  Gold: 5,
  Other: 0,
};

const RISK_DISCLOSURE =
  'Decision-support insight, not guaranteed investment advice. Markets carry risk; verify with your own judgement or an advisor before acting.';

function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`;
}

function inr(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export async function generateRecommendations(userId: string): Promise<{
  analytics: PortfolioAnalytics;
  recommendations: GeneratedRecommendation[];
}> {
  const [analytics, riskProfile, goals] = await Promise.all([
    computePortfolio(userId),
    prisma.riskProfile.findUnique({ where: { userId } }),
    prisma.goal.findMany({ where: { userId } }),
  ]);

  const recs: GeneratedRecommendation[] = [];

  const maxSingle = (riskProfile?.maxSinglePosition ?? 10) / 100;
  const maxSector = (riskProfile?.maxSectorExposure ?? 30) / 100;
  const liquidityNeed = riskProfile?.liquidityNeedMonths ?? 6;

  let target = DEFAULT_TARGET;
  if (riskProfile?.targetAllocation) {
    try {
      target = { ...DEFAULT_TARGET, ...JSON.parse(riskProfile.targetAllocation) };
    } catch {
      /* keep default */
    }
  } else if (riskProfile?.appetite) {
    target = targetForAppetite(riskProfile.appetite);
  }

  // 1) Single-position concentration
  for (const p of analytics.positions) {
    if (p.weight > maxSingle && p.currentValue > 0) {
      const excess = p.weight - maxSingle;
      const trimValue = excess * analytics.currentValue;
      recs.push({
        category: 'REDUCE_CONCENTRATION',
        action: 'TRIM',
        title: `Trim ${p.name} — ${pct(p.weight)} of portfolio exceeds ${pct(maxSingle)} cap`,
        instrumentId: p.instrumentId,
        rationale: {
          facts: [
            `${p.name} is ${pct(p.weight)} of the portfolio (${inr(p.currentValue)}).`,
            `Your single-position limit is ${pct(maxSingle)}.`,
            `Unrealised P&L on this holding is ${pct(p.pnlPct)}.`,
          ],
          assumptions: [
            'Position limit reflects your stated risk appetite.',
            'Current price is the last imported/known price.',
          ],
          recommendation: `Reduce by ~${inr(trimValue)} to bring it within the cap and redeploy into under-weight sleeves.`,
          risks: [
            'Trimming a winner can mean missing further upside.',
            p.pnlPct > 0 ? 'Selling may trigger capital-gains tax.' : 'Selling at a loss locks in the loss.',
          ],
        },
        score: Math.min(95, 60 + excess * 300),
        confidence: 'HIGH',
        riskWarning: RISK_DISCLOSURE,
        considerations: buildConsiderations(p),
      });
    }
  }

  // 2) Sector overexposure
  for (const s of analytics.sectorAllocation) {
    if (s.pct > maxSector && s.label !== 'Fund (look-through)') {
      recs.push({
        category: 'REDUCE_CONCENTRATION',
        action: 'TRIM',
        title: `Sector overweight: ${s.label} at ${pct(s.pct)} (cap ${pct(maxSector)})`,
        rationale: {
          facts: [`${s.label} exposure is ${pct(s.pct)} (${inr(s.value)}).`, `Your sector cap is ${pct(maxSector)}.`],
          assumptions: ['Sector classification comes from instrument reference data.'],
          recommendation: `Reduce ${s.label} exposure and diversify into under-represented sectors to lower single-sector risk.`,
          risks: ['Sector rotation timing is uncertain; reducing a leading sector may lag.'],
        },
        score: Math.min(90, 55 + (s.pct - maxSector) * 200),
        confidence: 'MEDIUM',
        riskWarning: RISK_DISCLOSURE,
        considerations: { tax: 'Rebalancing across sectors may realise gains/losses — check holding period.' },
      });
    }
  }

  // 3) Asset-allocation drift vs target
  const allocByClass = new Map(analytics.assetAllocation.map((a) => [a.label, a.pct]));
  for (const [cls, tgtPct] of Object.entries(target)) {
    if (tgtPct <= 0) continue;
    const cur = (allocByClass.get(cls) || 0) * 100;
    const drift = cur - tgtPct;
    if (Math.abs(drift) >= 7) {
      const action: GeneratedRecommendation['action'] = drift > 0 ? 'SELL' : 'BUY';
      const amount = (Math.abs(drift) / 100) * analytics.currentValue;
      recs.push({
        category: 'REBALANCE',
        action,
        title: `${cls} is ${drift > 0 ? 'over' : 'under'}-weight by ${Math.abs(drift).toFixed(0)}pp`,
        rationale: {
          facts: [`${cls} is ${cur.toFixed(0)}% of assets vs a ${tgtPct}% target.`],
          assumptions: ['Target allocation derives from your risk appetite / explicit targets.'],
          recommendation:
            drift > 0
              ? `Reduce ${cls} by ~${inr(amount)} and move toward under-weight classes.`
              : `Add ~${inr(amount)} to ${cls} to reach the target weight.`,
          risks: ['Rebalancing assumes the target is still appropriate for your horizon.'],
        },
        score: Math.min(85, 40 + Math.abs(drift) * 2),
        confidence: 'MEDIUM',
        riskWarning: RISK_DISCLOSURE,
        considerations: { tax: 'Prefer new contributions over selling to rebalance tax-efficiently.' },
      });
    }
  }

  // 4) Weak / underperforming holdings (avoid churn: require size + sustained loss)
  for (const p of analytics.positions) {
    const material = p.weight >= 0.03;
    if (material && p.pnlPct <= -0.2 && p.type !== 'CASH') {
      recs.push({
        category: 'EXIT_WEAK',
        action: 'SELL',
        title: `Review weak holding ${p.name} (${pct(p.pnlPct)})`,
        instrumentId: p.instrumentId,
        rationale: {
          facts: [
            `${p.name} is down ${pct(Math.abs(p.pnlPct))} vs cost (${inr(p.pnl)}).`,
            `It is ${pct(p.weight)} of the portfolio.`,
          ],
          assumptions: [
            'Underperformance is a screening signal, not a conviction call.',
            'No view on a near-term catalyst is assumed.',
          ],
          recommendation:
            'Reassess the thesis. If conviction is gone, consider switching to a stronger alternative; the loss may also be usable for tax harvesting.',
          risks: ['Selling near a low can crystallise losses before a recovery.'],
        },
        score: Math.min(80, 40 + Math.abs(p.pnlPct) * 100),
        confidence: 'LOW',
        riskWarning: RISK_DISCLOSURE,
        considerations: {
          ...buildConsiderations(p),
          tax: p.pnl < 0 ? 'Realising this loss can offset other capital gains (tax-loss harvesting).' : undefined,
        },
      });
    }
  }

  // 5) Liquidity / cash runway
  if (analytics.liquidity.monthlyOutflow > 0 && analytics.liquidity.cashRunwayMonths != null) {
    if (analytics.liquidity.cashRunwayMonths < liquidityNeed) {
      const gap = (liquidityNeed - analytics.liquidity.cashRunwayMonths) * analytics.liquidity.monthlyOutflow;
      recs.push({
        category: 'LIQUIDITY',
        action: 'ADD',
        title: `Build emergency liquidity — runway ${analytics.liquidity.cashRunwayMonths.toFixed(1)}m < ${liquidityNeed}m target`,
        rationale: {
          facts: [
            `Liquid assets ${inr(analytics.liquidity.liquidValue)} cover ${analytics.liquidity.cashRunwayMonths.toFixed(1)} months of ${inr(analytics.liquidity.monthlyOutflow)} outflow.`,
          ],
          assumptions: [`Target emergency runway is ${liquidityNeed} months.`, 'Monthly outflow approximated by EMIs.'],
          recommendation: `Hold ~${inr(gap)} more in liquid funds/sweep before adding risk assets.`,
          risks: ['Holding more cash drags long-term returns; balance against the safety benefit.'],
        },
        score: 70,
        confidence: 'HIGH',
        riskWarning: RISK_DISCLOSURE,
        considerations: { liquidity: 'Liquid funds / sweep FDs offer T+1 access with low volatility.' },
      });
    }
  }

  // 6) High-rate liability vs investment carry
  for (const l of analytics.liabilities.items) {
    if (l.rate >= 12 && l.outstanding > 0) {
      recs.push({
        category: 'LIQUIDITY',
        action: 'HOLD',
        title: `High-cost debt: ${l.name} at ${l.rate}%`,
        rationale: {
          facts: [`${l.name} outstanding ${inr(l.outstanding)} at ${l.rate}% p.a.`],
          assumptions: ['Equity is unlikely to reliably beat a guaranteed 12%+ after-tax cost.'],
          recommendation: 'Prioritise prepaying this debt over adding marginal equity risk; the guaranteed saving usually beats expected returns.',
          risks: ['Prepaying reduces liquidity; keep the emergency buffer intact first.'],
        },
        score: 75,
        confidence: 'MEDIUM',
        riskWarning: RISK_DISCLOSURE,
        considerations: { liquidity: 'Do not exhaust the emergency fund to prepay.' },
      });
    }
  }

  // 7) Fund overlap
  for (const pair of analytics.overlap.pairs) {
    if (pair.overlapPct >= 30) {
      recs.push({
        category: 'ADD_DIVERSIFIER',
        action: 'SWITCH',
        title: `High overlap: ${pair.a} ↔ ${pair.b} (${pair.overlapPct.toFixed(0)}%)`,
        rationale: {
          facts: [`These funds share ~${pair.overlapPct.toFixed(0)}% of holdings by weight.`],
          assumptions: ['Overlap computed from last-known fund disclosures.'],
          recommendation: 'Holding both adds cost without real diversification. Consider consolidating into one and using the other slot for a differentiated mandate.',
          risks: ['Switching funds may attract exit load / capital-gains tax — check holding period.'],
        },
        score: 60,
        confidence: 'MEDIUM',
        riskWarning: RISK_DISCLOSURE,
        considerations: { exitLoad: 'Check each fund’s exit-load window before switching.', tax: 'Redemptions may realise capital gains.' },
      });
    }
  }

  // 8) Goal gaps
  for (const g of goals) {
    const years = Math.max(0, (new Date(g.targetDate).getTime() - Date.now()) / (365 * 24 * 3600 * 1000));
    const projected = projectGoal(g.currentAmount, g.monthlyContribution, g.expectedReturn / 100, years);
    if (projected < g.targetAmount * 0.95 && years > 0.2) {
      const shortfall = g.targetAmount - projected;
      // required extra monthly (rough): shortfall spread with same return
      const r = g.expectedReturn / 100 / 12;
      const n = Math.round(years * 12);
      const factor = r === 0 ? n : (Math.pow(1 + r, n) - 1) / r;
      const extraMonthly = factor > 0 ? shortfall / factor : shortfall;
      recs.push({
        category: 'GOAL_GAP',
        action: 'ADD',
        title: `Goal "${g.name}" is projected to fall short`,
        rationale: {
          facts: [
            `Target ${inr(g.targetAmount)} by ${new Date(g.targetDate).getFullYear()}.`,
            `Projected corpus ${inr(projected)} at ${g.expectedReturn}% — short by ${inr(shortfall)}.`,
          ],
          assumptions: [`Assumed return ${g.expectedReturn}% p.a.`, `Current contribution ${inr(g.monthlyContribution)}/mo.`],
          recommendation: `Increase contribution by ~${inr(extraMonthly)}/mo, extend the horizon, or adjust the target.`,
          risks: ['Projections are sensitive to the return assumption; lower returns widen the gap.'],
        },
        score: Math.min(88, 50 + (shortfall / Math.max(g.targetAmount, 1)) * 60),
        confidence: 'MEDIUM',
        riskWarning: RISK_DISCLOSURE,
        considerations: {},
      });
    }
  }

  // De-duplicate & cap churn: keep at most 3 SELL/TRIM/EXIT actions, sort by score.
  recs.sort((a, b) => b.score - a.score);
  const churny = new Set(['SELL', 'TRIM']);
  let churnCount = 0;
  const limited: GeneratedRecommendation[] = [];
  for (const r of recs) {
    if (churny.has(r.action)) {
      if (churnCount >= 3) continue;
      churnCount++;
    }
    limited.push(r);
  }

  return { analytics, recommendations: limited };
}

function buildConsiderations(p: { exitLoadRules: { uptoDays: number; percent: number }[] | null; pnlPct: number; type: string }): Considerations {
  const c: Considerations = {};
  if (p.exitLoadRules && p.exitLoadRules.length) {
    const r = p.exitLoadRules[0];
    c.exitLoad = `Exit load ${r.percent}% if redeemed within ${r.uptoDays} days.`;
  }
  if (p.type === 'EQUITY' || p.type === 'MUTUAL_FUND') {
    c.tax = p.pnlPct >= 0 ? 'Gains may attract STCG/LTCG depending on holding period.' : 'Loss may be eligible for tax-loss harvesting.';
  }
  return c;
}

export function targetForAppetite(appetite: string): Record<string, number> {
  switch (appetite.toUpperCase()) {
    case 'CONSERVATIVE':
      return { Equity: 30, Debt: 50, Cash: 15, Gold: 5, Hybrid: 0, Other: 0 };
    case 'MODERATE':
      return { Equity: 45, Debt: 40, Cash: 10, Gold: 5, Hybrid: 0, Other: 0 };
    case 'BALANCED':
      return { Equity: 60, Debt: 25, Cash: 10, Gold: 5, Hybrid: 0, Other: 0 };
    case 'GROWTH':
      return { Equity: 75, Debt: 15, Cash: 5, Gold: 5, Hybrid: 0, Other: 0 };
    case 'AGGRESSIVE':
      return { Equity: 85, Debt: 8, Cash: 4, Gold: 3, Hybrid: 0, Other: 0 };
    default:
      return { Equity: 60, Debt: 25, Cash: 10, Gold: 5, Hybrid: 0, Other: 0 };
  }
}

/** Downside scenario: equity shock applied to equity-class value. */
export function downsideScenario(analytics: PortfolioAnalytics, equityShock: number) {
  const equityValue = analytics.assetAllocation
    .filter((a) => a.label === 'Equity' || a.label === 'Hybrid')
    .reduce((s, a) => s + a.value * (a.label === 'Hybrid' ? 0.6 : 1), 0);
  const nonEquity = analytics.currentValue - equityValue;
  const stressed = stressValue(equityValue, nonEquity, equityShock);
  const netAfter = stressed - analytics.totalLiabilities;
  return {
    equityShock,
    portfolioBefore: analytics.currentValue,
    portfolioAfter: stressed,
    loss: stressed - analytics.currentValue,
    netWorthBefore: analytics.netWorth,
    netWorthAfter: netAfter,
  };
}
