'use client';

import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { Card, Spinner, SectionTitle, inr } from '@/components/ui';
import { api } from '@/lib/client';

export default function LiabilitiesPage() {
  const [items, setItems] = useState<any[] | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const load = () => api<{ liabilities: any[] }>('/api/liabilities').then((d) => setItems(d.liabilities));
  useEffect(() => { load(); }, []);
  if (!items) return <><Header title="Liabilities" back /><Spinner /></>;

  const total = items.reduce((s, l) => s + l.outstanding, 0);
  const emi = items.reduce((s, l) => s + l.emiAmount, 0);
  async function del(id: string) { await api(`/api/liabilities/${id}`, { method: 'DELETE' }); load(); }

  return (
    <div>
      <Header title="Liabilities & Loans" back />
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Card><div className="stat-label">Total outstanding</div><div className="text-lg font-bold text-negative">{inr(total, true)}</div></Card>
          <Card><div className="stat-label">Monthly EMI</div><div className="text-lg font-bold">{inr(emi, true)}</div></Card>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary w-full">+ Add liability</button>
        {items.map((l) => (
          <Card key={l.id}>
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-bold text-gray-900">{l.name}</div>
                <div className="text-xs text-gray-400">{l.kind} · {l.lender || '—'}</div>
              </div>
              <span className={`pill ${l.interestRate >= 12 ? 'bg-red-50 text-negative' : 'bg-gray-100 text-gray-600'}`}>{l.interestRate}% p.a.</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center text-sm">
              <div><div className="stat-label">Outstanding</div><div className="font-semibold">{inr(l.outstanding, true)}</div></div>
              <div><div className="stat-label">EMI</div><div className="font-semibold">{inr(l.emiAmount, true)}</div></div>
              <div><div className="stat-label">Principal</div><div className="font-semibold">{inr(l.principal, true)}</div></div>
            </div>
            <button onClick={() => del(l.id)} className="mt-2 text-xs text-gray-400 hover:text-negative">Remove</button>
          </Card>
        ))}
      </div>
      {showAdd && <AddLiability onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); load(); }} />}
    </div>
  );
}

function AddLiability({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: '', kind: 'HOME_LOAN', outstanding: '', interestRate: '', emiAmount: '', lender: '' });
  const [err, setErr] = useState(''); const [saving, setSaving] = useState(false);
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  async function save() {
    setErr(''); setSaving(true);
    try {
      await api('/api/liabilities', { method: 'POST', body: JSON.stringify({
        name: f.name, kind: f.kind, outstanding: parseFloat(f.outstanding), interestRate: parseFloat(f.interestRate),
        emiAmount: parseFloat(f.emiAmount || '0'), lender: f.lender || undefined,
      }) });
      onSaved();
    } catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  }
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-3 text-base font-bold">Add Liability</h3>
        <div className="space-y-2.5">
          <input className="input" placeholder="Name *" value={f.name} onChange={(e) => set('name', e.target.value)} />
          <select className="input" value={f.kind} onChange={(e) => set('kind', e.target.value)}>{['HOME_LOAN', 'CAR_LOAN', 'PERSONAL_LOAN', 'CREDIT_CARD', 'EDUCATION_LOAN', 'OTHER'].map((k) => <option key={k}>{k}</option>)}</select>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Outstanding *</label><input className="input" inputMode="decimal" value={f.outstanding} onChange={(e) => set('outstanding', e.target.value)} /></div>
            <div><label className="label">Interest % *</label><input className="input" inputMode="decimal" value={f.interestRate} onChange={(e) => set('interestRate', e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">EMI/mo</label><input className="input" inputMode="decimal" value={f.emiAmount} onChange={(e) => set('emiAmount', e.target.value)} /></div>
            <div><label className="label">Lender</label><input className="input" value={f.lender} onChange={(e) => set('lender', e.target.value)} /></div>
          </div>
          {err && <p className="text-sm text-negative">{err}</p>}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="btn-ghost flex-1">Cancel</button>
            <button onClick={save} disabled={saving || !f.name || !f.outstanding} className="btn-primary flex-1">{saving ? 'Saving…' : 'Add'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
