'use client';

import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { Card, Spinner, SectionTitle } from '@/components/ui';
import { shortDate } from '@/lib/format';
import { api } from '@/lib/client';

export default function ConnectionsPage() {
  const [data, setData] = useState<{ sources: any[]; available: any[] } | null>(null);
  const load = () => api<any>('/api/datasources').then(setData);
  useEffect(() => { load(); }, []);
  if (!data) return <><Header title="Connections" back /><Spinner /></>;

  async function connect(a: any) {
    await api('/api/datasources', { method: 'POST', body: JSON.stringify({ name: a.label, adapter: a.key, type: a.type }) });
    load();
  }

  const grouped: Record<string, any[]> = {};
  for (const a of data.available) (grouped[a.type] ||= []).push(a);

  return (
    <div>
      <Header title="Feed Connections" back subtitle="Brokers, MF RTAs, banks" />
      <div className="space-y-3 p-4">
        <Card className="border-amber-100 bg-amber-50">
          <p className="text-xs text-amber-800">Live API sync is on the roadmap. Today, connecting registers the source and lets you import its CSV/statement export through the same pipeline — so switching to live feeds later requires no data migration.</p>
        </Card>

        {data.sources.length > 0 && (
          <>
            <SectionTitle>Connected</SectionTitle>
            {data.sources.map((s) => (
              <Card key={s.id} className="flex items-center justify-between">
                <div><div className="text-sm font-semibold">{s.name}</div><div className="text-xs text-gray-400">{s.adapter} · {s.type} · last sync {s.lastSyncAt ? shortDate(s.lastSyncAt) : 'never'}</div></div>
                <span className="pill bg-green-50 text-positive">{s.status}</span>
              </Card>
            ))}
          </>
        )}

        {Object.entries(grouped).map(([type, list]) => (
          <div key={type}>
            <SectionTitle>{type}</SectionTitle>
            {list.map((a) => (
              <Card key={a.key} className="flex items-center justify-between">
                <div><div className="text-sm font-semibold">{a.label}</div><div className="text-xs text-gray-400">{a.live ? 'API sync ready' : 'File import'}</div></div>
                <button onClick={() => connect(a)} className="btn-ghost px-3 py-1.5 text-xs">Connect</button>
              </Card>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
