// Core portfolio analytics. Loads a user's positions and derives allocation,
// concentration, performance (XIRR/CAGR), overlap, liquidity and net worth.

import { prisma } from './db';
import {
  xirr,
  cagr,
  herfindahl,
  type CashflowPoint,
} from './finance';
import { averageMonthlyExpense } from './analyticsMonthly';

export type AssetClass = 'Equity' | 'Debt' | 'Hybrid' | 'Cash' | 'Gold' | 'Other';

export interface PositionView {
  holdingId: string;
  instrumentId: string;
  name: string;
  symbol: string | null;
  type: string;
  assetClass: AssetClass;
  sector: string;
  marketCap: string;
  category: string | null;
  quantity: number;
  avgCost: number;
  currentPrice: number;
  invested: number;
  currentValue: number;
  pnl: number;
  pnlPct: number;
  weight: number; // share of total invested assets (0..1)
  isLiquid: boolean;
  exitLoadRules: { uptoDays: number; percent: number }[] | null;
}

export interface AllocationSlice {
  label: string;
  value: number;
  pct: number;
}

export interface OverlapPair {
  a: string;
  b: string;
  overlapPct: number;
  commonNames: string[];
}

export interface StockExposure {
  name: string;
  isin: string | null;
  // total look-through exposure across direct holdings + MF underlying, in value
  value: number;
  pct: number;
  via: string[];
}

export interface PortfolioAnalytics {
  asOf: string;
  investedValue: number;
  currentValue: number;
  totalPnL: number;
  totalPnLPct: number;
  liquidValue: number;
  totalLiabilities: number;
  netWorth: number;
  positions: PositionView[];
  assetAllocation: AllocationSlice[];
  sectorAllocation: AllocationSlice[];
  marketCapAllocation: AllocationSlice[];
  concentration: {
    hhi: number;
    effectiveN: number;
    topWeight: number;
    topName: string;
    top5Weight: number;
  };
  performance: {
    xirr: number | null;
    cagr: number | null;
    firstFlowDate: string | null;
  };
  liquidity: {
    liquidValue: number;
    monthlyEmi: number;
    monthlyOutflow: number;
    cashRunwayMonths: number | null;
  };
  liabilities: {
    totalOutstanding: number;
    monthlyEmi: number;
    weightedRate: number;
    items: { id: string; name: string; outstanding: number; rate: number; emi: number }[];
  };
  overlap: {
    pairs: OverlapPair[];
    topStocks: StockExposure[];
  };
}

function assetClassOf(type: string, mfCategory?: string | null): AssetClass {
  if (type === 'EQUITY' || type === 'ETF') return 'Equity';
  if (type === 'BOND') return 'Debt';
  if (type === 'CASH') return 'Cash';
  if (type === 'MUTUAL_FUND') {
    switch ((mfCategory || '').toUpperCase()) {
      case 'EQUITY':
      case 'INDEX':
        return 'Equity';
      case 'DEBT':
        return 'Debt';
      case 'LIQUID':
        return 'Cash';
      case 'HYBRID':
        return 'Hybrid';
      default:
        return 'Equity';
    }
  }
  return 'Other';
}

function toSlices(map: Map<string, number>, total: number): AllocationSlice[] {
  return [...map.entries()]
    .map(([label, value]) => ({
      label,
      value,
      pct: total > 0 ? value / total : 0,
    }))
    .sort((a, b) => b.value - a.value);
}

/** Resolve current unit price: holding override → latest Price → avg cost. */
function resolvePrice(
  override: number | null,
  prices: { price: number; asOf: Date }[],
  avgCost: number
): number {
  if (override != null && override > 0) return override;
  if (prices.length) {
    const latest = prices.reduce((a, b) => (a.asOf > b.asOf ? a : b));
    if (latest.price > 0) return latest.price;
  }
  return avgCost;
}

export async function computePortfolio(userId: string): Promise<PortfolioAnalytics> {
  const [holdings, liabilities, transactions] = await Promise.all([
    prisma.holding.findMany({
      where: { userId },
      include: {
        instrument: {
          include: { prices: true, mutualFund: true },
        },
      },
    }),
    prisma.liability.findMany({ where: { userId } }),
    prisma.transaction.findMany({ where: { userId }, orderBy: { tradeDate: 'asc' } }),
  ]);

  const positions: PositionView[] = holdings.map((h) => {
    const inst = h.instrument;
    const mf = inst.mutualFund;
    const price = resolvePrice(h.currentPrice ?? null, inst.prices, h.avgCost);
    const invested = h.quantity * h.avgCost;
    const currentValue = h.quantity * price;
    const pnl = currentValue - invested;
    let exitLoadRules: { uptoDays: number; percent: number }[] | null = null;
    if (mf?.exitLoadRules) {
      try {
        exitLoadRules = JSON.parse(mf.exitLoadRules);
      } catch {
        exitLoadRules = null;
      }
    }
    return {
      holdingId: h.id,
      instrumentId: inst.id,
      name: inst.name,
      symbol: inst.symbol,
      type: inst.type,
      assetClass: assetClassOf(inst.type, mf?.category),
      sector: inst.sector || (inst.type === 'MUTUAL_FUND' ? 'Fund (look-through)' : 'Unclassified'),
      marketCap: inst.marketCap || 'NA',
      category: mf?.subCategory || mf?.category || null,
      quantity: h.quantity,
      avgCost: h.avgCost,
      currentPrice: price,
      invested,
      currentValue,
      pnl,
      pnlPct: invested > 0 ? pnl / invested : 0,
      weight: 0, // filled below
      isLiquid: h.isLiquid || inst.type === 'CASH' || mf?.category === 'LIQUID',
      exitLoadRules,
    };
  });

  const currentValue = positions.reduce((s, p) => s + p.currentValue, 0);
  const investedValue = positions.reduce((s, p) => s + p.invested, 0);
  for (const p of positions) p.weight = currentValue > 0 ? p.currentValue / currentValue : 0;

  // Allocations
  const acMap = new Map<string, number>();
  const secMap = new Map<string, number>();
  const capMap = new Map<string, number>();
  for (const p of positions) {
    acMap.set(p.assetClass, (acMap.get(p.assetClass) || 0) + p.currentValue);
    secMap.set(p.sector, (secMap.get(p.sector) || 0) + p.currentValue);
    const capLabel =
      p.assetClass === 'Equity' ? p.marketCap || 'NA' : p.assetClass;
    capMap.set(capLabel, (capMap.get(capLabel) || 0) + p.currentValue);
  }

  // Concentration over positions
  const weights = positions.map((p) => p.currentValue);
  const { hhi, effectiveN } = herfindahl(weights);
  const sorted = [...positions].sort((a, b) => b.weight - a.weight);
  const topName = sorted[0]?.name || '—';
  const topWeight = sorted[0]?.weight || 0;
  const top5Weight = sorted.slice(0, 5).reduce((s, p) => s + p.weight, 0);

  // Performance: build cashflows from transactions; add current value as terminal inflow.
  const flows: CashflowPoint[] = [];
  for (const t of transactions) {
    if (t.amount !== 0) flows.push({ date: t.tradeDate, amount: t.amount });
  }
  let perfXirr: number | null = null;
  let perfCagr: number | null = null;
  let firstFlowDate: string | null = null;
  if (flows.length) {
    firstFlowDate = flows[0].date.toISOString();
    const withTerminal = [...flows, { date: new Date(), amount: currentValue }];
    perfXirr = xirr(withTerminal);
    const years =
      (Date.now() - flows[0].date.getTime()) / (365 * 24 * 3600 * 1000);
    const invested = -flows.filter((f) => f.amount < 0).reduce((s, f) => s + f.amount, 0);
    perfCagr = years > 0.1 ? cagr(invested, currentValue, years) : null;
  }

  // Liabilities
  const totalOutstanding = liabilities.reduce((s, l) => s + l.outstanding, 0);
  const monthlyEmi = liabilities.reduce((s, l) => s + (l.emiAmount || 0), 0);
  const weightedRate =
    totalOutstanding > 0
      ? liabilities.reduce((s, l) => s + l.interestRate * l.outstanding, 0) / totalOutstanding
      : 0;

  // Liquidity & cash runway (EMIs + average recent living expenses)
  const liquidValue = positions.filter((p) => p.isLiquid).reduce((s, p) => s + p.currentValue, 0);
  const avgMonthlyExpense = await averageMonthlyExpense(userId, 3);
  const monthlyOutflow = monthlyEmi + avgMonthlyExpense;
  const cashRunwayMonths = monthlyOutflow > 0 ? liquidValue / monthlyOutflow : null;

  // Overlap (look-through across MF underlying holdings + direct equity)
  const overlap = computeOverlap(positions, holdings, currentValue);

  return {
    asOf: new Date().toISOString(),
    investedValue,
    currentValue,
    totalPnL: currentValue - investedValue,
    totalPnLPct: investedValue > 0 ? (currentValue - investedValue) / investedValue : 0,
    liquidValue,
    totalLiabilities: totalOutstanding,
    netWorth: currentValue - totalOutstanding,
    positions: sorted,
    assetAllocation: toSlices(acMap, currentValue),
    sectorAllocation: toSlices(secMap, currentValue),
    marketCapAllocation: toSlices(capMap, currentValue),
    concentration: { hhi, effectiveN, topWeight, topName, top5Weight },
    performance: { xirr: perfXirr, cagr: perfCagr, firstFlowDate },
    liquidity: { liquidValue, monthlyEmi, monthlyOutflow, cashRunwayMonths },
    liabilities: {
      totalOutstanding,
      monthlyEmi,
      weightedRate,
      items: liabilities.map((l) => ({
        id: l.id,
        name: l.name,
        outstanding: l.outstanding,
        rate: l.interestRate,
        emi: l.emiAmount,
      })),
    },
    overlap,
  };
}

interface RawHolding {
  quantity: number;
  instrument: {
    id: string;
    name: string;
    isin: string | null;
    type: string;
    mutualFund: { portfolioHoldings: string | null; name?: string } | null;
  };
}

/**
 * Look-through stock exposure and pairwise MF overlap.
 * MF underlying holdings are stored as JSON [{name, isin, weight}] (weight 0..100).
 */
function computeOverlap(
  positions: PositionView[],
  holdings: RawHolding[],
  totalValue: number
): { pairs: OverlapPair[]; topStocks: StockExposure[] } {
  // Map instrumentId -> current value
  const valueById = new Map<string, number>();
  for (const p of positions) valueById.set(p.instrumentId, p.currentValue);

  // Build per-fund underlying weight maps
  const funds: { name: string; weights: Map<string, number>; value: number }[] = [];
  const stockExposure = new Map<string, StockExposure>();

  const addStock = (key: string, name: string, isin: string | null, value: number, via: string) => {
    const ex = stockExposure.get(key) || { name, isin, value: 0, pct: 0, via: [] };
    ex.value += value;
    if (!ex.via.includes(via)) ex.via.push(via);
    stockExposure.set(key, ex);
  };

  for (const h of holdings) {
    const inst = h.instrument;
    const value = valueById.get(inst.id) || 0;
    if (inst.type === 'EQUITY') {
      const key = (inst.isin || inst.name).toLowerCase();
      addStock(key, inst.name, inst.isin, value, 'Direct');
    } else if (inst.type === 'MUTUAL_FUND' && inst.mutualFund?.portfolioHoldings) {
      let underlying: { name: string; isin?: string; weight: number }[] = [];
      try {
        underlying = JSON.parse(inst.mutualFund.portfolioHoldings);
      } catch {
        underlying = [];
      }
      const wmap = new Map<string, number>();
      for (const u of underlying) {
        const key = (u.isin || u.name).toLowerCase();
        wmap.set(key, (wmap.get(key) || 0) + u.weight);
        addStock(key, u.name, u.isin ?? null, (value * u.weight) / 100, inst.name);
      }
      funds.push({ name: inst.name, weights: wmap, value });
    }
  }

  // Pairwise overlap: sum of min(weightA, weightB) over common stocks
  const pairs: OverlapPair[] = [];
  for (let i = 0; i < funds.length; i++) {
    for (let j = i + 1; j < funds.length; j++) {
      const a = funds[i];
      const b = funds[j];
      let overlap = 0;
      const common: string[] = [];
      for (const [k, wa] of a.weights) {
        const wb = b.weights.get(k);
        if (wb != null) {
          overlap += Math.min(wa, wb);
          common.push(k);
        }
      }
      if (overlap > 1) {
        pairs.push({
          a: a.name,
          b: b.name,
          overlapPct: overlap, // in percentage points of portfolio weight
          commonNames: common.slice(0, 10),
        });
      }
    }
  }
  pairs.sort((x, y) => y.overlapPct - x.overlapPct);

  const topStocks = [...stockExposure.values()]
    .map((s) => ({ ...s, pct: totalValue > 0 ? s.value / totalValue : 0 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 15);

  return { pairs: pairs.slice(0, 10), topStocks };
}
