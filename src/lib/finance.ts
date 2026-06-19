// Pure financial math. No DB / framework dependencies so these are unit-testable.

export interface CashflowPoint {
  date: Date;
  amount: number; // outflow negative (investment), inflow positive (redemption / current value)
}

/**
 * XIRR via Newton-Raphson with a bisection fallback. Returns annualized rate as
 * a decimal (0.12 = 12%), or null when it cannot converge / inputs are invalid.
 */
export function xirr(flows: CashflowPoint[], guess = 0.1): number | null {
  const points = [...flows].sort((a, b) => a.date.getTime() - b.date.getTime());
  if (points.length < 2) return null;
  const hasPos = points.some((p) => p.amount > 0);
  const hasNeg = points.some((p) => p.amount < 0);
  if (!hasPos || !hasNeg) return null;

  const t0 = points[0].date.getTime();
  const yearFrac = (d: Date) => (d.getTime() - t0) / (365 * 24 * 3600 * 1000);

  const npv = (rate: number) =>
    points.reduce((s, p) => s + p.amount / Math.pow(1 + rate, yearFrac(p.date)), 0);
  const dNpv = (rate: number) =>
    points.reduce((s, p) => {
      const t = yearFrac(p.date);
      return s - (t * p.amount) / Math.pow(1 + rate, t + 1);
    }, 0);

  // Newton-Raphson
  let rate = guess;
  for (let i = 0; i < 100; i++) {
    const f = npv(rate);
    const df = dNpv(rate);
    if (Math.abs(df) < 1e-10) break;
    const next = rate - f / df;
    if (!isFinite(next)) break;
    if (Math.abs(next - rate) < 1e-7) return next;
    rate = next;
  }

  // Bisection fallback over a wide bracket
  let lo = -0.9999;
  let hi = 10;
  let fLo = npv(lo);
  let fHi = npv(hi);
  if (fLo * fHi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-6) return mid;
    if (fLo * fMid < 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}

/** Compound annual growth rate. */
export function cagr(begin: number, end: number, years: number): number | null {
  if (begin <= 0 || years <= 0) return null;
  return Math.pow(end / begin, 1 / years) - 1;
}

/** Annualized volatility (std dev) from a series of period returns. */
export function volatility(returns: number[], periodsPerYear = 252): number | null {
  if (returns.length < 2) return null;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance =
    returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance) * Math.sqrt(periodsPerYear);
}

/** Max drawdown from a value series. Returns a negative decimal (e.g. -0.23). */
export function maxDrawdown(values: number[]): number {
  let peak = -Infinity;
  let mdd = 0;
  for (const v of values) {
    if (v > peak) peak = v;
    if (peak > 0) {
      const dd = (v - peak) / peak;
      if (dd < mdd) mdd = dd;
    }
  }
  return mdd;
}

/**
 * Herfindahl-Hirschman Index of concentration over weights (each 0..1).
 * 0 = perfectly diversified, 1 = single position. Also returns an effective N.
 */
export function herfindahl(weights: number[]): { hhi: number; effectiveN: number } {
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const norm = weights.map((w) => w / total);
  const hhi = norm.reduce((s, w) => s + w * w, 0);
  return { hhi, effectiveN: hhi > 0 ? 1 / hhi : 0 };
}

/**
 * Future value of a present sum plus a growing monthly contribution stream.
 * annualReturn and contributions both nominal.
 */
export function projectGoal(
  current: number,
  monthly: number,
  annualReturn: number,
  years: number
): number {
  const r = annualReturn / 12;
  const n = Math.round(years * 12);
  const fvCurrent = current * Math.pow(1 + r, n);
  const fvContrib = r === 0 ? monthly * n : monthly * ((Math.pow(1 + r, n) - 1) / r);
  return fvCurrent + fvContrib;
}

/**
 * Monte-Carlo-lite probability of hitting a goal target, modelling annual
 * returns as normal(mean, sigma). Deterministic seed for reproducibility.
 */
export function goalProbability(
  current: number,
  monthly: number,
  meanReturn: number,
  sigma: number,
  years: number,
  target: number,
  trials = 2000
): number {
  if (years <= 0) return current >= target ? 1 : 0;
  let success = 0;
  let seed = 12345;
  const rand = () => {
    // simple LCG for determinism
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const gauss = () => {
    // Box-Muller
    const u = Math.max(rand(), 1e-9);
    const v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const months = Math.round(years * 12);
  for (let t = 0; t < trials; t++) {
    let value = current;
    for (let m = 0; m < months; m++) {
      const annual = meanReturn + sigma * gauss();
      const monthlyR = Math.pow(1 + Math.max(annual, -0.95), 1 / 12) - 1;
      value = value * (1 + monthlyR) + monthly;
    }
    if (value >= target) success++;
  }
  return success / trials;
}

/** Apply a uniform shock (e.g. -0.2) to equity-like exposure only. */
export function stressValue(
  equityValue: number,
  nonEquityValue: number,
  equityShock: number,
  debtShock = 0
): number {
  return equityValue * (1 + equityShock) + nonEquityValue * (1 + debtShock);
}
