'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/dashboard', label: 'Home', icon: 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10' },
  { href: '/portfolio', label: 'Portfolio', icon: 'M4 19V5m4 14V9m4 10V3m4 16v-6m4 6V7' },
  { href: '/goals', label: 'Goals', icon: 'M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1' },
  { href: '/advisor', label: 'Advisor', icon: 'M12 2l2.5 6.5L21 9l-5 4.5L17.5 21 12 17l-5.5 4L8 13.5 3 9l6.5-.5z' },
  { href: '/more', label: 'More', icon: 'M4 6h16M4 12h16M4 18h16' },
];

export default function BottomNav() {
  const path = usePathname();
  return (
    <>
      <Link
        href="/copilot"
        aria-label="AI Copilot"
        className="fixed bottom-20 left-1/2 z-30 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg shadow-brand-600/30 active:scale-95 sm:left-auto sm:right-[calc(50%-14rem)]"
      >
        <span className="text-[10px] font-bold leading-none">AI</span>
      </Link>
      <nav className="fixed bottom-0 left-1/2 z-20 w-full max-w-md -translate-x-1/2 border-t border-gray-200 bg-white/95 backdrop-blur sm:max-w-lg">
        <div className="grid grid-cols-5">
          {TABS.map((t) => {
            const active = path === t.href || path.startsWith(t.href + '/');
            return (
              <Link key={t.href} href={t.href} className="flex flex-col items-center gap-0.5 py-2.5">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={active ? '#1f66f1' : '#9ca3af'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d={t.icon} />
                </svg>
                <span className={`text-[10px] font-medium ${active ? 'text-brand-600' : 'text-gray-400'}`}>{t.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
