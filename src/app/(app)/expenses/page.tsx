'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import Header from '@/components/Header';
import { Card, Spinner, SectionTitle, Stat, COLORS } from '@/components/ui';
import { inr } from '@/lib/format';
import { shortDate } from '@/lib/format';
import { api } from '@/lib/client';

const CATEGORIES = ['HOUSING', 'FOOD', 'TRANSPORT', 'UTILITIES', 'EMI', 'INSURANCE', 'HEALTH', 'ENTERTAINMENT', 'EDUCATION', 'SHOPPING', 'OTHER'];
const ICONS: Record<string, string> = {
  HOUSING: '🏠', FOOD: '🍽️', TRANSPORT: '🚗', UTILITIES: '💡', EMI: '🏦', INSURANCE: '🛡️',
  HEALTH: '⚕️', ENTERTAINMENT: '🎬', EDUCATION: '📚', SHOPPING: '🛍️', OTHER: '📦',
};

export default function ExpensesPage() {
  const [data, setData] = useState<any>(null);
  const [showAdd, setShowAdd] = useState(false);
  const load = () => api('/api/expenses').then(setData);
  useEffect(() => { load(); }, []);

  if (!data) return <><Header title="Expenses" back /><Spinner /></>;

  async function del(id: string) { await api(`/api/expenses/${id}`, { method: 'DELETE' }); load(); }

  const pieData = data.byCategory.map((c: any) => ({ label: c.category, value: c.amount }));

  return (
    <div>
      <Header title="Expense Tracker" back subtitle="This month & history" />
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Card><Stat label="This month" value={inr(data.thisMonthTotal, true)} tone="neg" sub={`${data.byCategory.length} categories`} /></Card>
          <Card className="flex items-center justify-center">
            <Link href="/analytics" className="text-center text-sm font-semibold text-brand-600">See monthly<br />trends →</Link>
          </Card>
        </div>

        <button onClick={() => setShowAdd(true)} className="btn-primary w-full">+ Add expense</button>

        {data.byCategory.length > 0 && (
          <>
            <SectionTitle>This Month by Category</SectionTitle>
            <Card>
              <div className="flex items-center gap-3">
                <div className="h-32 w-32 shrink-0">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={pieData} dataKey="value" nameKey="label" innerRadius={34} outerRadius={60} paddingAngle={2} stroke="none">
                        {pieData.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 space-y-1">
                  {data.byCategory.slice(0, 6).map((c: any, i: number) => (
                    <div key={c.category} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-gray-700"><span className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{ICONS[c.category]} {c.category}</span>
                      <span className="font-semibold">{inr(c.amount, true)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </>
        )}

        <SectionTitle>Recent</SectionTitle>
        {data.expenses.length === 0 && <Card><p className="py-6 text-center text-sm text-gray-400">No expenses yet. Add one to start tracking.</p></Card>}
        {data.expenses.slice(0, 60).map((e: any) => (
          <Card key={e.id} className="flex items-center gap-3 py-3">
            <span className="text-xl">{ICONS[e.category] || '📦'}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-gray-800">{e.description || e.category}</div>
              <div className="text-xs text-gray-400">{e.category}{e.recurring ? ' · recurring' : ''} · {shortDate(e.spentAt)}</div>
            </div>
            <div className="text-sm font-bold text-negative">−{inr(e.amount, true)}</div>
            <button onClick={() => del(e.id)} className="text-gray-300 hover:text-negative" aria-label="Delete">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V4h8v2m-1 0v14H9V6" /></svg>
            </button>
          </Card>
        ))}
      </div>
      {showAdd && <AddExpense onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); load(); }} />}
    </div>
  );
}

function AddExpense({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ category: 'FOOD', description: '', amount: '', spentAt: today, recurring: false });
  const [err, setErr] = useState(''); const [saving, setSaving] = useState(false);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  async function save() {
    setErr(''); setSaving(true);
    try {
      await api('/api/expenses', { method: 'POST', body: JSON.stringify({
        category: f.category, description: f.description || undefined, amount: parseFloat(f.amount),
        spentAt: f.spentAt, recurring: f.recurring,
      }) });
      onSaved();
    } catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  }
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-3 text-base font-bold">Add Expense</h3>
        <div className="space-y-2.5">
          <select className="input" value={f.category} onChange={(e) => set('category', e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{ICONS[c]} {c}</option>)}
          </select>
          <input className="input" placeholder="Description (optional)" value={f.description} onChange={(e) => set('description', e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Amount *</label><input className="input" inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value)} /></div>
            <div><label className="label">Date</label><input className="input" type="date" value={f.spentAt} onChange={(e) => set('spentAt', e.target.value)} /></div>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" checked={f.recurring} onChange={(e) => set('recurring', e.target.checked)} className="accent-brand-600" />
            Recurring monthly (counts toward cash-runway outflow)
          </label>
          {err && <p className="text-sm text-negative">{err}</p>}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="btn-ghost flex-1">Cancel</button>
            <button onClick={save} disabled={saving || !f.amount} className="btn-primary flex-1">{saving ? 'Saving…' : 'Add'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
