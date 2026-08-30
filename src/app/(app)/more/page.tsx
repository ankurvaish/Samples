'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import { Card } from '@/components/ui';
import { api } from '@/lib/client';

const LINKS = [
  { href: '/analytics', label: 'Analytics', desc: 'Monthly revenue & cash-flow charts', icon: '📈' },
  { href: '/expenses', label: 'Expense Tracker', desc: 'Track spending by category', icon: '🧾' },
  { href: '/liabilities', label: 'Liabilities & Loans', desc: 'EMIs, outstanding, interest', icon: '🏦' },
  { href: '/risk', label: 'Risk Profile', desc: 'Appetite, horizon, target allocation', icon: '🎚️' },
  { href: '/import', label: 'Import Center', desc: 'Upload CSV/Excel, broker statements', icon: '⬆️' },
  { href: '/connections', label: 'Feed Connections', desc: 'Brokers, CAMS/KFintech, banks', icon: '🔌' },
  { href: '/decisions', label: 'Decision Log', desc: 'Recommendations & actions history', icon: '📝' },
  { href: '/alerts', label: 'Alerts & Watchlist', desc: 'Signals and tracked instruments', icon: '🔔' },
];

export default function MorePage() {
  const router = useRouter();
  async function logout() {
    await api('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }
  return (
    <div>
      <Header title="More" />
      <div className="space-y-2 p-4">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href}>
            <Card className="flex items-center gap-3">
              <span className="text-2xl">{l.icon}</span>
              <div className="flex-1">
                <div className="text-sm font-semibold text-gray-900">{l.label}</div>
                <div className="text-xs text-gray-400">{l.desc}</div>
              </div>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" strokeWidth="2"><path d="M9 18l6-6-6-6" /></svg>
            </Card>
          </Link>
        ))}
        <button onClick={logout} className="btn-ghost mt-4 w-full text-negative">Sign out</button>
        <p className="pt-3 text-center text-[11px] text-gray-400">Portfolio Manager · MVP · Decision-support only, not financial advice.</p>
      </div>
    </div>
  );
}
