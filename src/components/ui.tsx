'use client';

import { ReactNode } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { inr, pct, signClass } from '@/lib/format';

export const COLORS = ['#1f66f1', '#16a34a', '#d97706', '#7c3aed', '#dc2626', '#0891b2', '#db2777', '#65a30d', '#9333ea', '#0d9488'];

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between px-1">
      <h2 className="text-sm font-bold text-gray-700">{children}</h2>
      {action}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'pos' | 'neg' }) {
  return (
    <div>
      <div className="stat-label">{label}</div>
      <div className={`text-lg font-bold ${tone === 'pos' ? 'text-positive' : tone === 'neg' ? 'text-negative' : 'text-gray-900'}`}>{value}</div>
      {sub != null && <div className="text-xs text-gray-500">{sub}</div>}
    </div>
  );
}

export function Donut({ data, centerLabel, centerValue }: { data: { label: string; value: number }[]; centerLabel?: string; centerValue?: string }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="relative h-44 w-full">
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="label" innerRadius={52} outerRadius={78} paddingAngle={2} stroke="none">
            {data.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-[10px] uppercase tracking-wide text-gray-400">{centerLabel}</div>
        <div className="text-sm font-bold text-gray-800">{centerValue}</div>
        <div className="text-[10px] text-gray-400">{total > 0 ? '' : 'no data'}</div>
      </div>
    </div>
  );
}

export function Legend({ data }: { data: { label: string; value: number; pct: number }[] }) {
  return (
    <div className="mt-2 space-y-1.5">
      {data.map((d, i) => (
        <div key={d.label} className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-2 truncate">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
            <span className="truncate text-gray-700">{d.label}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-gray-500">{inr(d.value, true)}</span>
            <span className="w-12 text-right font-semibold text-gray-800">{pct(d.pct)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function BarRow({ label, pct: p, value, max = 1, danger }: { label: string; pct: number; value?: string; max?: number; danger?: boolean }) {
  const width = Math.min(100, (p / max) * 100);
  return (
    <div className="mb-2">
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-gray-700">{label}</span>
        <span className="font-semibold text-gray-800">{value ?? pct(p)}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
        <div className={`h-full rounded-full ${danger ? 'bg-negative' : 'bg-brand-500'}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

export function ChangeBadge({ value }: { value: number }) {
  return <span className={`pill ${value >= 0 ? 'bg-green-50 text-positive' : 'bg-red-50 text-negative'}`}>{value >= 0 ? '▲' : '▼'} {pct(Math.abs(value))}</span>;
}

export function Spinner() {
  return (
    <div className="flex items-center justify-center py-16">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
    </div>
  );
}

export function ConfidencePill({ level }: { level: string }) {
  const map: Record<string, string> = { HIGH: 'bg-green-50 text-positive', MEDIUM: 'bg-amber-50 text-warn', LOW: 'bg-gray-100 text-gray-600' };
  return <span className={`pill ${map[level] || map.LOW}`}>{level} confidence</span>;
}

export function ActionPill({ action }: { action: string }) {
  const map: Record<string, string> = {
    BUY: 'bg-green-50 text-positive', ADD: 'bg-green-50 text-positive',
    SELL: 'bg-red-50 text-negative', TRIM: 'bg-red-50 text-negative',
    SWITCH: 'bg-violet-50 text-violet-700', HOLD: 'bg-gray-100 text-gray-600',
  };
  return <span className={`pill ${map[action] || 'bg-gray-100 text-gray-600'}`}>{action}</span>;
}

export { inr, pct, signClass };
