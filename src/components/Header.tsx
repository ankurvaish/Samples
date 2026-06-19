'use client';

import { useRouter } from 'next/navigation';

export default function Header({ title, subtitle, back }: { title: string; subtitle?: string; back?: boolean }) {
  const router = useRouter();
  return (
    <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-gray-100 bg-white/95 px-4 py-3 backdrop-blur">
      {back && (
        <button onClick={() => router.back()} aria-label="Back" className="-ml-1 rounded-lg p-1 text-gray-500 hover:bg-gray-100">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
      )}
      <div className="min-w-0">
        <h1 className="truncate text-base font-bold text-gray-900">{title}</h1>
        {subtitle && <p className="truncate text-xs text-gray-500">{subtitle}</p>}
      </div>
    </header>
  );
}
