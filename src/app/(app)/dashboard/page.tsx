'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import { Card, Stat, Donut, Legend, Spinner, ChangeBadge, BarRow, SectionTitle } from '@/components/ui';
import { inr, pct, signClass } from '@/lib/format';
import { api } from '@/lib/client';
import type { PortfolioAnalytics } from '@/lib/portfolio';

export default function Dashboard() {
  const [data, setData] = useState<PortfolioAnalytics | null>(null);
  const [scenario, setScenario] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<PortfolioAnalytics>('/api/portfolio').then(setData).catch((e) => setError(e.message));
    api('/api/scenario?shock=-0.2').then(setScenario).catch(() => {});
  }, []);

  if (error) return <div className="p-6 text-sm text-negative">{error}</div>;
  if (!data) return <><Header title="Dashboard" /><Spinner /></>;

  const topMovers = [...data.positions].sort((a, b) => Math.abs(b.pnlPct) - Math.abs(a.pnlPct)).slice(0, 4);

  return (
    <div>
      <Header title="Net Worth" subtitle={`Updated ${new Date(data.asOf).toLocaleString('en-IN')}`} />
      <div className="space-y-3 p-4">
        {/* Hero */}
        <Card className="bg-gradient-to-br from-brand-600 to-brand-800 text-white">
          <div className="stat-label text-brand-100">Net Worth</div>
          <div className="text-3xl font-black">{inr(data.netWorth)}</div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-[10px] uppercase text-brand-100">Assets</div>
              <div className="text-sm font-bold">{inr(data.currentValue, true)}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-brand-100">Liabilities</div>
              <div className="text-sm font-bold">{inr(data.totalLiabilities, true)}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-brand-100">P&L</div>
              <div className="text-sm font-bold">{pct(data.totalPnLPct)}</div>
            </div>
          </div>
        </Card>

        {/* Key metrics */}
        <div className="grid grid-cols-2 gap-3">
          <Card><Stat label="Invested" value={inr(data.investedValue, true)} sub={`Current ${inr(data.currentValue, true)}`} /></Card>
          <Card><Stat label="Unrealised P&L" value={inr(data.totalPnL, true)} tone={data.totalPnL >= 0 ? 'pos' : 'neg'} sub={<ChangeBadge value={data.totalPnLPct} />} /></Card>
          <Card><Stat label="XIRR" value={data.performance.xirr != null ? pct(data.performance.xirr) : '—'} sub="Money-weighted return" /></Card>
          <Card><Stat label="Diversification" value={data.concentration.effectiveN.toFixed(1)} sub={`Top holding ${pct(data.concentration.topWeight)}`} /></Card>
        </div>

        {/* Allocation */}
        <SectionTitle action={<Link href="/portfolio" className="text-xs font-semibold text-brand-600">View all</Link>}>Asset Allocation</SectionTitle>
        <Card>
          <Donut data={data.assetAllocation} centerLabel="Assets" centerValue={inr(data.currentValue, true)} />
          <Legend data={data.assetAllocation} />
        </Card>

        {/* Concentration */}
        <SectionTitle>Top Holdings</SectionTitle>
        <Card>
          {data.positions.slice(0, 5).map((p) => (
            <div key={p.holdingId} className="flex items-center justify-between border-b border-gray-50 py-2 last:border-0">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-gray-800">{p.name}</div>
                <div className="text-xs text-gray-400">{p.type === 'MUTUAL_FUND' ? p.category : `${p.sector} · ${p.marketCap}`}</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-semibold text-gray-800">{inr(p.currentValue, true)}</div>
                <div className={`text-xs ${signClass(p.pnlPct)}`}>{pct(p.pnlPct)} · {pct(p.weight)}</div>
              </div>
            </div>
          ))}
        </Card>

        {/* Movers */}
        <SectionTitle>Biggest Movers</SectionTitle>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {topMovers.map((p) => (
            <Card key={p.holdingId} className="min-w-[140px]">
              <div className="truncate text-xs font-semibold text-gray-700">{p.name}</div>
              <div className={`mt-1 text-lg font-bold ${signClass(p.pnlPct)}`}>{pct(p.pnlPct)}</div>
              <div className="text-xs text-gray-400">{inr(p.pnl, true)}</div>
            </Card>
          ))}
        </div>

        {/* Downside scenario */}
        {scenario && (
          <>
            <SectionTitle>Downside Stress (−20% equity)</SectionTitle>
            <Card>
              <div className="flex items-center justify-between">
                <Stat label="Portfolio after shock" value={inr(scenario.portfolioAfter, true)} sub={`Loss ${inr(scenario.loss, true)}`} tone="neg" />
                <Stat label="Net worth after" value={inr(scenario.netWorthAfter, true)} />
              </div>
              <p className="mt-2 text-[11px] text-gray-400">Uniform shock estimate on equity/hybrid exposure — not a forecast.</p>
            </Card>
          </>
        )}

        <div className="mt-2 grid grid-cols-2 gap-2">
          <Link href="/analytics" className="btn-ghost w-full">📈 Analytics</Link>
          <Link href="/advisor" className="btn-primary w-full">Recommendations →</Link>
        </div>
        <p className="px-2 pb-2 pt-1 text-center text-[11px] text-gray-400">Decision-support only — not guaranteed investment advice.</p>
      </div>
    </div>
  );
}
