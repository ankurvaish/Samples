'use client';

import { useEffect, useState, useRef } from 'react';
import Header from '@/components/Header';
import { Card, Spinner, SectionTitle } from '@/components/ui';
import { shortDate } from '@/lib/format';
import { api } from '@/lib/client';

const SAMPLE = `type,name,symbol,isin,quantity,avg_cost,current_price,sector,market_cap
EQUITY,Bharti Airtel,BHARTIARTL,INE397D01024,50,1100,1480,Telecom,LARGE
EQUITY,Asian Paints,ASIANPAINT,INE021A01026,20,3200,2900,Consumer,LARGE
MUTUAL_FUND,Nippon India Small Cap - Direct Growth,,,1200,95,168,,SMALL
CASH,ICICI Savings,,,1,250000,250000,,`;

export default function ImportPage() {
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [adapter, setAdapter] = useState('generic_csv');
  const [mode, setMode] = useState<'snapshot' | 'merge'>('merge');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [adapters, setAdapters] = useState<any[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadJobs = () => api<{ jobs: any[] }>('/api/import').then((d) => setJobs(d.jobs));
  useEffect(() => { loadJobs(); api<{ available: any[] }>('/api/datasources').then((d) => setAdapters(d.available)); }, []);

  async function upload(file: File) {
    setBusy(true); setError(''); setResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('adapter', adapter);
      fd.append('mode', mode);
      const res = await fetch('/api/import', { method: 'POST', body: fd });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Import failed');
      setResult(body.summary);
      loadJobs();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  function downloadSample() {
    const blob = new Blob([SAMPLE], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'holdings_template.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <Header title="Import Center" back subtitle="Upload holdings — CSV, Excel, broker exports" />
      <div className="space-y-3 p-4">
        <Card>
          <label className="label">Source / adapter</label>
          <select className="input" value={adapter} onChange={(e) => setAdapter(e.target.value)}>
            {adapters.map((a) => <option key={a.key} value={a.key}>{a.label}{a.live ? ' (live sync ready)' : ''}</option>)}
          </select>
          <label className="label mt-3">Mode</label>
          <div className="flex gap-1.5">
            <button onClick={() => setMode('merge')} className={`chip ${mode === 'merge' ? 'bg-brand-600 text-white' : ''}`}>Merge (add/update)</button>
            <button onClick={() => setMode('snapshot')} className={`chip ${mode === 'snapshot' ? 'bg-brand-600 text-white' : ''}`}>Snapshot (replace)</button>
          </div>

          <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <button onClick={() => fileRef.current?.click()} disabled={busy} className="btn-primary mt-4 w-full">
            {busy ? 'Importing…' : 'Choose file to upload'}
          </button>
          <button onClick={downloadSample} className="mt-2 w-full text-center text-xs text-brand-600">Download CSV template</button>
        </Card>

        {error && <Card className="border-red-100 bg-red-50"><p className="text-sm text-negative">{error}</p></Card>}

        {result && (
          <Card className="border-green-100 bg-green-50">
            <div className="text-sm font-bold text-positive">Import {result.status}</div>
            <div className="mt-1 grid grid-cols-4 gap-2 text-center text-sm">
              <div><div className="stat-label">Imported</div><div className="font-bold">{result.rowsImported}</div></div>
              <div><div className="stat-label">Created</div><div className="font-bold">{result.report.created}</div></div>
              <div><div className="stat-label">Updated</div><div className="font-bold">{result.report.updated}</div></div>
              <div><div className="stat-label">Skipped</div><div className="font-bold">{result.rowsSkipped}</div></div>
            </div>
            {result.report.warnings?.length > 0 && (
              <details className="mt-2 text-xs text-gray-600"><summary>Warnings ({result.report.warnings.length})</summary><ul className="list-disc pl-4">{result.report.warnings.slice(0, 8).map((w: string, i: number) => <li key={i}>{w}</li>)}</ul></details>
            )}
          </Card>
        )}

        <SectionTitle>Import History</SectionTitle>
        {!jobs ? <Spinner /> : jobs.length === 0 ? <Card><p className="py-4 text-center text-sm text-gray-400">No imports yet.</p></Card> : jobs.map((j) => (
          <Card key={j.id} className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">{j.adapter} · {j.trigger}</div>
              <div className="text-xs text-gray-400">{shortDate(j.startedAt)} · {j.rowsImported} imported, {j.rowsSkipped} skipped</div>
            </div>
            <span className={`pill ${j.status === 'success' ? 'bg-green-50 text-positive' : j.status === 'partial' ? 'bg-amber-50 text-warn' : 'bg-red-50 text-negative'}`}>{j.status}</span>
          </Card>
        ))}
      </div>
    </div>
  );
}
