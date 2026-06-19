'use client';

import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { Card, Spinner } from '@/components/ui';
import { api } from '@/lib/client';

export default function DecisionsPage() {
  const [data, setData] = useState<any>(null);
  useEffect(() => { api('/api/alerts').then(setData); }, []);
  if (!data) return <><Header title="Decision Log" back /><Spinner /></>;

  const colors: Record<string, string> = { ACCEPTED: 'bg-green-50 text-positive', EXECUTED: 'bg-brand-50 text-brand-700', DISMISSED: 'bg-gray-100 text-gray-500', NOTE: 'bg-amber-50 text-warn', RECOMMENDED: 'bg-violet-50 text-violet-700' };

  return (
    <div>
      <Header title="Decision Log" back subtitle="Every recommendation & action, timestamped" />
      <div className="space-y-2 p-4">
        {data.decisions.length === 0 && <Card><p className="py-6 text-center text-sm text-gray-400">No decisions logged yet. Accept or dismiss advisor ideas to build your log.</p></Card>}
        {data.decisions.map((d: any) => (
          <Card key={d.id}>
            <div className="flex items-center justify-between">
              <span className={`pill ${colors[d.event] || 'bg-gray-100 text-gray-500'}`}>{d.event}</span>
              <span className="text-[11px] text-gray-400">{new Date(d.createdAt).toLocaleString('en-IN')}</span>
            </div>
            <div className="mt-1.5 text-sm font-medium text-gray-800">{d.summary}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}
