'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest, AuthResult } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest<AuthResult>('/auth/web/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      router.replace('/workspace');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="shell"><p className="eyebrow">CLEAR ENERGY</p><h1>Grid V2</h1><p>Sign in to your workspace.</p>
    <form onSubmit={submit} className="auth-form">
      <label>Email<input autoComplete="username" type="email" required maxLength={255} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label>Password<input autoComplete="current-password" type="password" required minLength={8} maxLength={200} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button disabled={busy} type="submit">{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
    <a href="/">Back</a>
  </main>;
}
