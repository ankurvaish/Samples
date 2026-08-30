'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, ComposedChart, Line,
} from 'recharts';
import Header from '@/components/Header';
import { Card, Spinner, SectionTitle, Stat } from '@/components/ui';
import { inr } from '@/lib/format';
import { api } from '@/lib/client';
import type { MonthlyAnalytics } from '@/lib/analyticsMonthly';

const RANGES = [6, 12, 24];

function axisFmt(n: number) {
  const a = Math.abs(n);
  if (a >= 1e7) return `${(n / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${(n / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(0)}K`;
  return `${n}`;
}

function TipBox({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-2 text-xs shadow-md">
      <div className="mb-1 font-semibold text-gray-700">{label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-3">
          <span style={{ color: p.color || p.fill }}>{p.name}</span>
          <span className="font-medium">{inr(p.value, true)}</span>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsPage() {
  const [data, setData] = useState<MonthlyAnalytics | null>(null);
  const [range, setRange] = useState(12);

  useEffect(() => {
    setData(null);
    api<MonthlyAnalytics>(`/api/analytics/monthly?months=${range}`).then(setData);
  }, [range]);

  return (
    <div>
      <Header title="Analytics" subtitle="Monthly revenue & cash flow" />
      <div className="sticky top-[57px] z-10 flex gap-1 border-b border-gray-100 bg-white px-3 py-2">
        {RANGES.map((r) => (
          <button key={r} onClick={() => setRange(r)} className={`chip ${range === r ? 'bg-brand-600 text-white' : ''}`}>{r} months</button>
        ))}
        <Link href="/expenses" className="chip ml-auto bg-amber-50 text-warn">Expenses →</Link>
      </div>

      {!data ? <Spinner /> : (
        <div className="space-y-3 p-4">
          {/* Summary */}
          <div className="grid grid-cols-2 gap-3">
            <Card><Stat label={`Income (${data.totals.months}m)`} value={inr(data.totals.income, true)} sub={`Avg ${inr(data.totals.avgIncome, true)}/mo`} tone="pos" /></Card>
            <Card><Stat label={`Expenses (${data.totals.months}m)`} value={inr(data.totals.expenses, true)} sub={`Avg ${inr(data.totals.avgExpense, true)}/mo`} tone="neg" /></Card>
            <Card><Stat label="Net cash flow" value={inr(data.totals.netCashflow, true)} tone={data.totals.netCashflow >= 0 ? 'pos' : 'neg'} sub="Income − expenses" /></Card>
            <Card><Stat label="Invested" value={inr(data.totals.contributions, true)} sub={`Redemptions ${inr(data.totals.redemptions, true)}`} /></Card>
          </div>

          {/* Revenue earned: dividends + interest, stacked */}
          <SectionTitle>Revenue Earned (income)</SectionTitle>
          <Card>
            <p className="mb-1 text-xs text-gray-400">Dividends & interest received each month.</p>
            <div className="h-56 w-full">
              <ResponsiveContainer>
                <BarChart data={data.months} margin={{ top: 6, right: 4, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} interval="preserveStartEnd" />
                  <YAxis tickFormatter={axisFmt} tick={{ fontSize: 10, fill: '#94a3b8' }} width={38} />
                  <Tooltip content={<TipBox />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="dividends" name="Dividends" stackId="a" fill="#1f66f1" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="interest" name="Interest" stackId="a" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Income vs Expenses */}
          <SectionTitle>Income vs Expenses</SectionTitle>
          <Card>
            <div className="h-56 w-full">
              <ResponsiveContainer>
                <ComposedChart data={data.months} margin={{ top: 6, right: 4, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} interval="preserveStartEnd" />
                  <YAxis tickFormatter={axisFmt} tick={{ fontSize: 10, fill: '#94a3b8' }} width={38} />
                  <Tooltip content={<TipBox />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="income" name="Income" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#dc2626" radius={[4, 4, 0, 0]} />
                  <Line dataKey="netCashflow" name="Net" stroke="#1f66f1" strokeWidth={2} dot={{ r: 2 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Contributions */}
          <SectionTitle>Invested per Month</SectionTitle>
          <Card>
            <div className="h-48 w-full">
              <ResponsiveContainer>
                <BarChart data={data.months} margin={{ top: 6, right: 4, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} interval="preserveStartEnd" />
                  <YAxis tickFormatter={axisFmt} tick={{ fontSize: 10, fill: '#94a3b8' }} width={38} />
                  <Tooltip content={<TipBox />} />
                  <Bar dataKey="contributions" name="Invested" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <p className="px-2 text-center text-[11px] text-gray-400">Revenue = dividends + interest received. Realized gains from sales are shown as redemptions. Figures come from your transactions and expenses.</p>
        </div>
      )}
    </div>
  );
}
