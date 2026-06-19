'use client';

import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { Card, Spinner, SectionTitle, inr } from '@/components/ui';
import { api } from '@/lib/client';

export default function AlertsPage() {
  const [data, setData] = useState<any>(null);
  useEffect(() => { api('/api/alerts').then(setData); }, []);
  if (!data) return <><Header title="Alerts" back /><Spinner /></>;

  const sev: Record<string, string> = { critical: 'border-red-100 bg-red-50', warning: 'border-amber-100 bg-amber-50', info: 'border-gray-100 bg-white' };

  return (
    <div>
      <Header title="Alerts & Watchlist" back />
      <div className="space-y-3 p-4">
        <SectionTitle>Alerts</SectionTitle>
        {data.alerts.length === 0 && <Card><p className="py-4 text-center text-sm text-gray-400">No alerts.</p></Card>}
        {data.alerts.map((a: any) => (
          <Card key={a.id} className={sev[a.severity]}>
            <div className="flex items-center justify-between"><div className="text-sm font-bold text-gray-900">{a.title}</div><span className="pill bg-white/60 text-gray-600">{a.type}</span></div>
            <p className="mt-1 text-xs text-gray-600">{a.message}</p>
          </Card>
        ))}

        <SectionTitle>Watchlist</SectionTitle>
        {data.watchlist.length === 0 && <Card><p className="py-4 text-center text-sm text-gray-400">Watchlist is empty.</p></Card>}
        {data.watchlist.map((w: any) => (
          <Card key={w.id} className="flex items-center justify-between">
            <div><div className="text-sm font-semibold">{w.name}</div><div className="text-xs text-gray-400">{w.symbol} {w.note ? `· ${w.note}` : ''}</div></div>
            {w.targetPrice && <span className="pill bg-brand-50 text-brand-700">target {inr(w.targetPrice)}</span>}
          </Card>
        ))}
      </div>
    </div>
  );
}
