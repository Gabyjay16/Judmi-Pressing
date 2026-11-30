import { useState, type FormEvent } from 'react';

interface LoginGateProps {
  onAuthenticated: () => void;
}

export function LoginGate({ onAuthenticated }: LoginGateProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string; authenticated?: boolean };
      if (!response.ok || !result.authenticated) {
        setError(result.error || 'Sign in failed. Check the password and try again.');
        return;
      }
      setPassword('');
      onAuthenticated();
    } catch {
      setError('Could not connect securely. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-dvh bg-[#f8fafc] px-5 py-10 text-slate-900">
      <div className="mx-auto flex min-h-[75vh] w-full max-w-md flex-col justify-center">
        <div className="mb-8">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-xl font-bold text-white" aria-hidden="true">
            J
          </div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Judmi Pressing</p>
          <h1 className="text-3xl font-bold tracking-tight">Sign in to continue</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">This workspace contains customer records and garment photos. Enter your private app password to access it.</p>
        </div>

        <form onSubmit={submit} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <label htmlFor="app-password" className="mb-2 block text-sm font-medium text-slate-800">App password</label>
          <input
            id="app-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={16}
            maxLength={1024}
            required
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-200"
            placeholder="At least 16 characters"
          />
          {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={busy || password.length < 16}
            className="mt-5 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="mt-5 text-center text-xs text-slate-500">Your session is protected with an HttpOnly, secure cookie and expires after 12 hours.</p>
      </div>
    </main>
  );
}
