'use client';

import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { Card, Spinner, SectionTitle, inr, pct } from '@/components/ui';
import { shortDate } from '@/lib/format';
import { api } from '@/lib/client';

export default function GoalsPage() {
  const [goals, setGoals] = useState<any[] | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const load = () => api<{ goals: any[] }>('/api/goals').then((d) => setGoals(d.goals));
  useEffect(() => { load(); }, []);

  if (!goals) return <><Header title="Goals" /><Spinner /></>;

  async function del(id: string) { await api(`/api/goals/${id}`, { method: 'DELETE' }); load(); }

  return (
    <div>
      <Header title="Financial Goals" subtitle={`${goals.length} goals tracked`} />
      <div className="space-y-3 p-4">
        <button onClick={() => setShowAdd(true)} className="btn-primary w-full">+ New Goal</button>
        {goals.length === 0 && <Card><p className="py-6 text-center text-sm text-gray-400">No goals yet. Add one to track progress.</p></Card>}
        {goals.map((g) => {
          const progress = Math.min(1, g.currentAmount / g.targetAmount);
          const projPct = Math.min(1, g.projected / g.targetAmount);
          return (
            <Card key={g.id}>
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-sm font-bold text-gray-900">{g.name}</div>
                  <div className="text-xs text-gray-400">{g.kind} · target {shortDate(g.targetDate)} · {g.years.toFixed(1)}y</div>
                </div>
                <span className={`pill ${g.onTrack ? 'bg-green-50 text-positive' : 'bg-red-50 text-negative'}`}>{g.onTrack ? 'On track' : 'Off track'}</span>
              </div>

              <div className="mt-3 flex justify-between text-xs text-gray-500">
                <span>Now {inr(g.currentAmount, true)}</span>
                <span>Target {inr(g.targetAmount, true)}</span>
              </div>
              <div className="relative mt-1 h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                <div className="absolute h-full rounded-full bg-brand-200" style={{ width: `${projPct * 100}%` }} title="Projected" />
                <div className="absolute h-full rounded-full bg-brand-600" style={{ width: `${progress * 100}%` }} title="Funded today" />
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-gray-400">
                <span>● Funded {pct(progress)}</span>
                <span className="text-brand-400">● Projected {inr(g.projected, true)}</span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-gray-50 pt-3 text-center">
                <div><div className="stat-label">SIP/mo</div><div className="text-sm font-bold">{inr(g.monthlyContribution, true)}</div></div>
                <div><div className="stat-label">Assumed</div><div className="text-sm font-bold">{g.expectedReturn}%</div></div>
                <div><div className="stat-label">Success prob.</div><div className={`text-sm font-bold ${g.probability > 0.7 ? 'text-positive' : g.probability > 0.4 ? 'text-warn' : 'text-negative'}`}>{pct(g.probability, 0)}</div></div>
              </div>
              <button onClick={() => del(g.id)} className="mt-2 text-xs text-gray-400 hover:text-negative">Remove</button>
            </Card>
          );
        })}
        <p className="px-2 text-center text-[11px] text-gray-400">Projections use your assumed return; success probability is a Monte-Carlo estimate, not a guarantee.</p>
      </div>
      {showAdd && <AddGoal onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); load(); }} />}
    </div>
  );
}

function AddGoal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: '', kind: 'CUSTOM', targetAmount: '', targetDate: '', currentAmount: '', monthlyContribution: '', expectedReturn: '11' });
  const [err, setErr] = useState(''); const [saving, setSaving] = useState(false);
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  async function save() {
    setErr(''); setSaving(true);
    try {
      await api('/api/goals', { method: 'POST', body: JSON.stringify({
        name: f.name, kind: f.kind, targetAmount: parseFloat(f.targetAmount), targetDate: f.targetDate,
        currentAmount: parseFloat(f.currentAmount || '0'), monthlyContribution: parseFloat(f.monthlyContribution || '0'),
        expectedReturn: parseFloat(f.expectedReturn || '10'),
      }) });
      onSaved();
    } catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  }
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-3 text-base font-bold">New Goal</h3>
        <div className="space-y-2.5">
          <input className="input" placeholder="Goal name *" value={f.name} onChange={(e) => set('name', e.target.value)} />
          <select className="input" value={f.kind} onChange={(e) => set('kind', e.target.value)}>{['RETIREMENT', 'EDUCATION', 'HOME', 'EMERGENCY', 'WEALTH', 'CUSTOM'].map((k) => <option key={k}>{k}</option>)}</select>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Target amount *</label><input className="input" inputMode="decimal" value={f.targetAmount} onChange={(e) => set('targetAmount', e.target.value)} /></div>
            <div><label className="label">Target date *</label><input className="input" type="date" value={f.targetDate} onChange={(e) => set('targetDate', e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div><label className="label">Saved now</label><input className="input" inputMode="decimal" value={f.currentAmount} onChange={(e) => set('currentAmount', e.target.value)} /></div>
            <div><label className="label">SIP/mo</label><input className="input" inputMode="decimal" value={f.monthlyContribution} onChange={(e) => set('monthlyContribution', e.target.value)} /></div>
            <div><label className="label">Return %</label><input className="input" inputMode="decimal" value={f.expectedReturn} onChange={(e) => set('expectedReturn', e.target.value)} /></div>
          </div>
          {err && <p className="text-sm text-negative">{err}</p>}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="btn-ghost flex-1">Cancel</button>
            <button onClick={save} disabled={saving || !f.name || !f.targetAmount || !f.targetDate} className="btn-primary flex-1">{saving ? 'Saving…' : 'Add goal'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
