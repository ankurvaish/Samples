'use client';

import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { Card, Spinner } from '@/components/ui';
import { api } from '@/lib/client';

const APPETITES = ['CONSERVATIVE', 'MODERATE', 'BALANCED', 'GROWTH', 'AGGRESSIVE'];
const HORIZONS = [{ v: 'SHORT', l: 'Short (<3y)' }, { v: 'MEDIUM', l: 'Medium (3-7y)' }, { v: 'LONG', l: 'Long (>7y)' }];

export default function RiskPage() {
  const [p, setP] = useState<any>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { api<{ profile: any }>('/api/risk').then((d) => setP(d.profile)); }, []);
  if (!p) return <><Header title="Risk Profile" back /><Spinner /></>;

  async function save() {
    const res = await api<{ profile: any }>('/api/risk', { method: 'PUT', body: JSON.stringify({
      appetite: p.appetite, horizon: p.horizon,
      maxSinglePosition: Number(p.maxSinglePosition), maxSectorExposure: Number(p.maxSectorExposure),
      liquidityNeedMonths: Number(p.liquidityNeedMonths),
    }) });
    setP(res.profile); setSaved(true); setTimeout(() => setSaved(false), 2000);
  }

  let target: Record<string, number> = {};
  try { target = p.targetAllocation ? JSON.parse(p.targetAllocation) : {}; } catch {}

  return (
    <div>
      <Header title="Risk Profile" back />
      <div className="space-y-3 p-4">
        <Card>
          <label className="label">Risk appetite</label>
          <div className="flex flex-wrap gap-1.5">
            {APPETITES.map((a) => (
              <button key={a} onClick={() => setP({ ...p, appetite: a })} className={`chip ${p.appetite === a ? 'bg-brand-600 text-white' : ''}`}>{a}</button>
            ))}
          </div>
          <label className="label mt-4">Investment horizon</label>
          <div className="flex gap-1.5">
            {HORIZONS.map((h) => (
              <button key={h.v} onClick={() => setP({ ...p, horizon: h.v })} className={`chip ${p.horizon === h.v ? 'bg-brand-600 text-white' : ''}`}>{h.l}</button>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <Slider label="Max single position" value={p.maxSinglePosition} suffix="%" min={5} max={25} onChange={(v) => setP({ ...p, maxSinglePosition: v })} />
          <Slider label="Max sector exposure" value={p.maxSectorExposure} suffix="%" min={15} max={50} onChange={(v) => setP({ ...p, maxSectorExposure: v })} />
          <Slider label="Emergency runway target" value={p.liquidityNeedMonths} suffix=" months" min={3} max={12} onChange={(v) => setP({ ...p, liquidityNeedMonths: v })} />
        </Card>

        {Object.keys(target).length > 0 && (
          <Card>
            <div className="stat-label mb-2">Target allocation (from appetite)</div>
            {Object.entries(target).map(([k, v]) => (
              <div key={k} className="mb-1.5">
                <div className="flex justify-between text-xs"><span>{k}</span><span className="font-semibold">{v}%</span></div>
                <div className="h-2 w-full rounded-full bg-gray-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${v}%` }} /></div>
              </div>
            ))}
            <p className="mt-2 text-[11px] text-gray-400">Save to apply this target. The Advisor compares your live allocation to it.</p>
          </Card>
        )}

        <button onClick={save} className="btn-primary w-full">{saved ? 'Saved ✓' : 'Save profile'}</button>
      </div>
    </div>
  );
}

function Slider({ label, value, suffix, min, max, onChange }: { label: string; value: number; suffix: string; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="flex justify-between"><label className="label">{label}</label><span className="text-sm font-bold text-brand-600">{value}{suffix}</span></div>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-brand-600" />
    </div>
  );
}
