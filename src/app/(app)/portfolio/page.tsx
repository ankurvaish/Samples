'use client';

import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { Card, Donut, Legend, Spinner, BarRow, SectionTitle, inr, pct, signClass } from '@/components/ui';
import { api } from '@/lib/client';
import type { PortfolioAnalytics } from '@/lib/portfolio';

type Tab = 'holdings' | 'funds' | 'exposure' | 'overlap';

export default function PortfolioPage() {
  const [data, setData] = useState<PortfolioAnalytics | null>(null);
  const [tab, setTab] = useState<Tab>('holdings');
  const [showAdd, setShowAdd] = useState(false);

  const load = () => api<PortfolioAnalytics>('/api/portfolio').then(setData);
  useEffect(() => { load(); }, []);

  if (!data) return <><Header title="Portfolio" /><Spinner /></>;

  const equities = data.positions.filter((p) => p.type === 'EQUITY' || p.type === 'ETF');
  const funds = data.positions.filter((p) => p.type === 'MUTUAL_FUND');
  const others = data.positions.filter((p) => !['EQUITY', 'ETF', 'MUTUAL_FUND'].includes(p.type));

  async function del(id: string) {
    await api(`/api/holdings/${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <div>
      <Header title="Portfolio" subtitle={`${inr(data.currentValue)} · ${data.positions.length} positions`} />
      <div className="sticky top-[57px] z-10 flex gap-1 overflow-x-auto border-b border-gray-100 bg-white px-3 py-2">
        {(['holdings', 'funds', 'exposure', 'overlap'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`chip capitalize ${tab === t ? 'bg-brand-600 text-white' : ''}`}>{t}</button>
        ))}
        <button onClick={() => setShowAdd(true)} className="chip ml-auto bg-green-50 text-positive">+ Add</button>
      </div>

      <div className="space-y-3 p-4">
        {tab === 'holdings' && (
          <>
            <PositionList title="Stocks & ETFs" items={equities} onDelete={del} />
            {others.length > 0 && <PositionList title="Cash & Others" items={others} onDelete={del} />}
          </>
        )}

        {tab === 'funds' && (
          funds.length ? <PositionList title="Mutual Funds" items={funds} onDelete={del} showCategory /> : <Empty text="No mutual funds yet." />
        )}

        {tab === 'exposure' && (
          <>
            <SectionTitle>Sector Allocation</SectionTitle>
            <Card>
              {data.sectorAllocation.map((s) => (
                <BarRow key={s.label} label={s.label} pct={s.pct} value={`${pct(s.pct)} · ${inr(s.value, true)}`} danger={s.pct > 0.3} />
              ))}
            </Card>
            <SectionTitle>Market-cap & Class</SectionTitle>
            <Card>
              <Donut data={data.marketCapAllocation} centerLabel="Assets" centerValue={inr(data.currentValue, true)} />
              <Legend data={data.marketCapAllocation} />
            </Card>
            <SectionTitle>Concentration</SectionTitle>
            <Card>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><div className="stat-label">Top position</div><div className="font-bold">{data.concentration.topName}</div><div className="text-xs text-gray-500">{pct(data.concentration.topWeight)}</div></div>
                <div><div className="stat-label">Top-5 weight</div><div className="font-bold">{pct(data.concentration.top5Weight)}</div></div>
                <div><div className="stat-label">HHI index</div><div className="font-bold">{data.concentration.hhi.toFixed(3)}</div></div>
                <div><div className="stat-label">Effective N</div><div className="font-bold">{data.concentration.effectiveN.toFixed(1)}</div></div>
              </div>
            </Card>
          </>
        )}

        {tab === 'overlap' && (
          <>
            <SectionTitle>Fund Overlap</SectionTitle>
            {data.overlap.pairs.length ? data.overlap.pairs.map((p, i) => (
              <Card key={i}>
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-gray-800">{p.a.split(' - ')[0]} ↔ {p.b.split(' - ')[0]}</div>
                  <span className={`pill ${p.overlapPct > 30 ? 'bg-red-50 text-negative' : 'bg-amber-50 text-warn'}`}>{p.overlapPct.toFixed(0)}%</span>
                </div>
                <p className="mt-1 text-xs text-gray-500">Shared weight in overlapping holdings. High overlap = paying for duplicate exposure.</p>
              </Card>
            )) : <Empty text="No significant fund overlap detected." />}

            <SectionTitle>Look-through Stock Exposure</SectionTitle>
            <Card>
              {data.overlap.topStocks.slice(0, 10).map((s) => (
                <div key={s.name} className="flex items-center justify-between border-b border-gray-50 py-1.5 last:border-0">
                  <div className="min-w-0"><div className="truncate text-sm text-gray-800">{s.name}</div><div className="text-[11px] text-gray-400">via {s.via.slice(0, 2).join(', ')}{s.via.length > 2 ? '…' : ''}</div></div>
                  <div className="text-right text-sm font-semibold">{pct(s.pct)}<div className="text-[11px] font-normal text-gray-400">{inr(s.value, true)}</div></div>
                </div>
              ))}
            </Card>
          </>
        )}
      </div>

      {showAdd && <AddHolding onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); load(); }} />}
    </div>
  );
}

function PositionList({ title, items, onDelete, showCategory }: { title: string; items: any[]; onDelete: (id: string) => void; showCategory?: boolean }) {
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <Card>
        {items.length === 0 && <p className="py-2 text-sm text-gray-400">Nothing here yet.</p>}
        {items.map((p) => (
          <div key={p.holdingId} className="group flex items-center justify-between border-b border-gray-50 py-2.5 last:border-0">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-gray-800">{p.name}</div>
              <div className="text-xs text-gray-400">{showCategory ? p.category : `${p.quantity} @ ${inr(p.avgCost)}`}</div>
            </div>
            <div className="px-3 text-right">
              <div className="text-sm font-semibold text-gray-800">{inr(p.currentValue, true)}</div>
              <div className={`text-xs ${signClass(p.pnlPct)}`}>{pct(p.pnlPct)} · {pct(p.weight)}</div>
            </div>
            <button onClick={() => onDelete(p.holdingId)} className="text-gray-300 hover:text-negative" aria-label="Delete">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V4h8v2m-1 0v14H9V6" /></svg>
            </button>
          </div>
        ))}
      </Card>
    </>
  );
}

function Empty({ text }: { text: string }) {
  return <Card><p className="py-6 text-center text-sm text-gray-400">{text}</p></Card>;
}

function AddHolding({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ type: 'EQUITY', name: '', symbol: '', sector: '', marketCap: 'LARGE', quantity: '', avgCost: '', currentPrice: '', category: '' });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: string) => setF({ ...f, [k]: v });

  async function save() {
    setErr(''); setSaving(true);
    try {
      await api('/api/holdings', {
        method: 'POST',
        body: JSON.stringify({
          type: f.type, name: f.name, symbol: f.symbol || undefined, sector: f.sector || undefined,
          marketCap: f.marketCap, quantity: parseFloat(f.quantity), avgCost: parseFloat(f.avgCost),
          currentPrice: f.currentPrice ? parseFloat(f.currentPrice) : undefined, category: f.category || undefined,
        }),
      });
      onSaved();
    } catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-3 text-base font-bold">Add Holding</h3>
        <div className="space-y-2.5">
          <select className="input" value={f.type} onChange={(e) => set('type', e.target.value)}>
            {['EQUITY', 'ETF', 'MUTUAL_FUND', 'BOND', 'CASH', 'OTHER'].map((t) => <option key={t}>{t}</option>)}
          </select>
          <input className="input" placeholder="Name *" value={f.name} onChange={(e) => set('name', e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <input className="input" placeholder="Symbol" value={f.symbol} onChange={(e) => set('symbol', e.target.value)} />
            {f.type === 'MUTUAL_FUND'
              ? <select className="input" value={f.category} onChange={(e) => set('category', e.target.value)}><option value="">Category</option>{['EQUITY', 'DEBT', 'HYBRID', 'LIQUID', 'INDEX'].map((c) => <option key={c}>{c}</option>)}</select>
              : <input className="input" placeholder="Sector" value={f.sector} onChange={(e) => set('sector', e.target.value)} />}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input className="input" placeholder="Qty *" inputMode="decimal" value={f.quantity} onChange={(e) => set('quantity', e.target.value)} />
            <input className="input" placeholder="Avg cost *" inputMode="decimal" value={f.avgCost} onChange={(e) => set('avgCost', e.target.value)} />
            <input className="input" placeholder="LTP/NAV" inputMode="decimal" value={f.currentPrice} onChange={(e) => set('currentPrice', e.target.value)} />
          </div>
          {f.type === 'EQUITY' && (
            <select className="input" value={f.marketCap} onChange={(e) => set('marketCap', e.target.value)}>{['LARGE', 'MID', 'SMALL', 'MULTI', 'NA'].map((c) => <option key={c}>{c}</option>)}</select>
          )}
          {err && <p className="text-sm text-negative">{err}</p>}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="btn-ghost flex-1">Cancel</button>
            <button onClick={save} disabled={saving || !f.name || !f.quantity} className="btn-primary flex-1">{saving ? 'Saving…' : 'Add'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
