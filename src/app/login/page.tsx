'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('demo@portfolio.app');
  const [password, setPassword] = useState('demo1234');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const url = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      await api(url, { method: 'POST', body: JSON.stringify({ email, password, name }) });
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app-frame flex flex-col justify-center px-6">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-xl font-black text-white">₹</div>
        <h1 className="text-2xl font-black text-gray-900">Portfolio Manager</h1>
        <p className="mt-1 text-sm text-gray-500">Stocks · Funds · Liabilities · Goals · AI Copilot</p>
      </div>

      <form onSubmit={submit} className="card space-y-3">
        {mode === 'register' && (
          <div>
            <label className="label">Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </div>
        )}
        <div>
          <label className="label">Email</label>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="label">Password</label>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === 'register' ? 8 : undefined} />
        </div>
        {error && <p className="text-sm text-negative">{error}</p>}
        <button className="btn-primary w-full" disabled={loading}>
          {loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
      </form>

      <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="mt-4 text-center text-sm text-brand-600">
        {mode === 'login' ? "New here? Create an account" : 'Have an account? Sign in'}
      </button>

      {mode === 'login' && (
        <p className="mt-6 text-center text-xs text-gray-400">Demo login is pre-filled · demo@portfolio.app / demo1234</p>
      )}
    </div>
  );
}
