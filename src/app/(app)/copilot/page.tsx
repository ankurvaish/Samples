'use client';

import { useState, useRef, useEffect } from 'react';
import Header from '@/components/Header';
import { api } from '@/lib/client';

const SUGGESTIONS = [
  'How is my portfolio doing?',
  'Am I on track for my goals?',
  'Where am I overexposed?',
  'What should I rebalance?',
  'Which holdings are risky?',
  'What happens if the market falls 20%?',
  'How do my liabilities affect my goals?',
];

interface Msg { role: 'user' | 'assistant'; text: string; facts?: string[]; assumptions?: string[]; disclosure?: string; source?: string }

export default function CopilotPage() {
  const [messages, setMessages] = useState<Msg[]>([
    { role: 'assistant', text: 'Hi! I can answer questions about your portfolio — grounded only in your data. Try a suggestion below or ask anything.' },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, loading]);

  async function send(q: string) {
    if (!q.trim() || loading) return;
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setInput('');
    setLoading(true);
    try {
      const res = await api<any>('/api/copilot', { method: 'POST', body: JSON.stringify({ question: q }) });
      setMessages((m) => [...m, { role: 'assistant', text: res.answer, facts: res.citedFacts, assumptions: res.assumptions, disclosure: res.disclosure, source: res.source }]);
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', text: `Sorry — ${(e as Error).message}` }]);
    } finally { setLoading(false); }
  }

  return (
    <div className="flex h-screen flex-col">
      <Header title="AI Copilot" subtitle="Grounded in your portfolio data" />
      <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm ${m.role === 'user' ? 'bg-brand-600 text-white' : 'bg-white border border-gray-100 text-gray-800'}`}>
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.facts && m.facts.length > 0 && (
                <details className="mt-2 text-xs text-gray-500">
                  <summary className="cursor-pointer font-semibold text-brand-600">Facts used ({m.facts.length})</summary>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">{m.facts.map((f, j) => <li key={j}>{f}</li>)}</ul>
                  {m.assumptions && <div className="mt-1.5"><b>Assumptions:</b> {m.assumptions.join('; ')}</div>}
                </details>
              )}
              {m.disclosure && <p className="mt-1.5 text-[10px] italic text-gray-400">{m.disclosure} {m.source === 'rules' ? '(offline mode)' : ''}</p>}
            </div>
          </div>
        ))}
        {loading && <div className="flex justify-start"><div className="rounded-2xl border border-gray-100 bg-white px-4 py-3"><div className="flex gap-1"><Dot /><Dot d="150" /><Dot d="300" /></div></div></div>}
        <div ref={endRef} />
      </div>

      <div className="border-t border-gray-100 bg-white p-3">
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
          {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="chip">{s}</button>)}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2">
          <input className="input" placeholder="Ask about your portfolio…" value={input} onChange={(e) => setInput(e.target.value)} />
          <button className="btn-primary px-4" disabled={loading || !input.trim()}>Send</button>
        </form>
      </div>
    </div>
  );
}

function Dot({ d = '0' }: { d?: string }) {
  return <span className="h-2 w-2 animate-bounce rounded-full bg-gray-300" style={{ animationDelay: `${d}ms` }} />;
}
