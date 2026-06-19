// Shared formatting helpers (safe for client and server components).

export function inr(n: number | null | undefined, compact = false): string {
  if (n == null || isNaN(n)) return '—';
  if (compact) {
    const abs = Math.abs(n);
    if (abs >= 1e7) return `₹${(n / 1e7).toFixed(2)}Cr`;
    if (abs >= 1e5) return `₹${(n / 1e5).toFixed(2)}L`;
    if (abs >= 1e3) return `₹${(n / 1e3).toFixed(1)}K`;
  }
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function pct(n: number | null | undefined, digits = 1): string {
  if (n == null || isNaN(n)) return '—';
  return `${(n * 100).toFixed(digits)}%`;
}

export function signClass(n: number | null | undefined): string {
  if (n == null) return 'text-gray-500';
  return n > 0 ? 'text-positive' : n < 0 ? 'text-negative' : 'text-gray-500';
}

export function shortDate(d: string | Date | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
