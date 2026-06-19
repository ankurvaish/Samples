'use client';

import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { Card, Spinner, SectionTitle, ConfidencePill, ActionPill, inr, pct } from '@/components/ui';
import { api } from '@/lib/client';

export default function AdvisorPage() {
  const [recs, setRecs] = useState<any[] | null>(null);
  const [scenario, setScenario] = useState<any>(null);
  const [acted, setActed] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<number | null>(0);

  useEffect(() => {
    api<{ recommendations: any[]; scenario: any }>('/api/recommendations').then((d) => {
      setRecs(d.recommendations);
      setScenario(d.scenario);
    });
  }, []);

  async function act(rec: any, decision: 'accepted' | 'dismissed' | 'executed') {
    await api('/api/recommendations', { method: 'POST', body: JSON.stringify({ ...rec, decision }) });
    setActed((a) => ({ ...a, [rec.title]: decision }));
  }

  if (!recs) return <><Header title="Advisor" /><Spinner /></>;

  return (
    <div>
      <Header title="Advisor" subtitle="Alpha-seeking ideas with risk controls" />
      <div className="space-y-3 p-4">
        {scenario && (
          <Card className="border-amber-100 bg-amber-50">
            <div className="text-xs font-bold uppercase text-warn">If equity drops 20%</div>
            <div className="mt-1 flex justify-between text-sm">
              <span>Portfolio {inr(scenario.portfolioBefore, true)} → <b>{inr(scenario.portfolioAfter, true)}</b></span>
              <span className="font-bold text-negative">{inr(scenario.loss, true)}</span>
            </div>
          </Card>
        )}

        <SectionTitle>{recs.length} Recommendations</SectionTitle>
        {recs.length === 0 && <Card><p className="py-6 text-center text-sm text-gray-400">Portfolio is balanced against your settings — no actions needed.</p></Card>}

        {recs.map((r, i) => {
          const decided = acted[r.title];
          const isOpen = open === i;
          return (
            <Card key={i} className={decided ? 'opacity-60' : ''}>
              <button className="w-full text-left" onClick={() => setOpen(isOpen ? null : i)}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ActionPill action={r.action} />
                    <ConfidencePill level={r.confidence} />
                    <span className="pill bg-gray-100 text-gray-500">score {r.score.toFixed(0)}</span>
                  </div>
                  <svg className={`mt-1 shrink-0 transition ${isOpen ? 'rotate-180' : ''}`} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg>
                </div>
                <div className="mt-2 text-sm font-bold text-gray-900">{r.title}</div>
              </button>

              {isOpen && (
                <div className="mt-3 space-y-3 border-t border-gray-50 pt-3 text-sm">
                  <Block title="Facts" tone="text-gray-700" items={r.rationale.facts} />
                  <Block title="Assumptions" tone="text-amber-700" items={r.rationale.assumptions} />
                  <div>
                    <div className="text-xs font-bold uppercase text-brand-600">Recommendation</div>
                    <p className="mt-0.5 text-gray-800">{r.rationale.recommendation}</p>
                  </div>
                  <Block title="Risks" tone="text-negative" items={r.rationale.risks} />
                  {r.considerations && (r.considerations.tax || r.considerations.exitLoad || r.considerations.liquidity) && (
                    <div className="rounded-xl bg-gray-50 p-2.5 text-xs text-gray-600">
                      {r.considerations.tax && <div>💰 <b>Tax:</b> {r.considerations.tax}</div>}
                      {r.considerations.exitLoad && <div>⏳ <b>Exit load:</b> {r.considerations.exitLoad}</div>}
                      {r.considerations.liquidity && <div>💧 <b>Liquidity:</b> {r.considerations.liquidity}</div>}
                    </div>
                  )}
                  <p className="text-[11px] italic text-gray-400">{r.riskWarning}</p>

                  {decided ? (
                    <div className="text-center text-xs font-semibold text-gray-500">Logged as “{decided}” in your decision log.</div>
                  ) : (
                    <div className="flex gap-2">
                      <button onClick={() => act(r, 'dismissed')} className="btn-ghost flex-1">Dismiss</button>
                      <button onClick={() => act(r, 'accepted')} className="btn-primary flex-1">Accept & log</button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
        <p className="px-2 text-center text-[11px] text-gray-400">Decision-support insights, not guaranteed advice. Verify before acting.</p>
      </div>
    </div>
  );
}

function Block({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  if (!items?.length) return null;
  return (
    <div>
      <div className={`text-xs font-bold uppercase ${tone}`}>{title}</div>
      <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-gray-700">
        {items.map((it, i) => <li key={i}>{it}</li>)}
      </ul>
    </div>
  );
}
