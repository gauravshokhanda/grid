'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest, AuthResult, SessionUser } from '@/lib/api';

export default function WorkspacePage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [token, setToken] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void apiRequest<AuthResult>('/auth/web/refresh', { method: 'POST' })
      .then(async (session) => {
        await apiRequest<SessionUser>('/auth/me', { headers: { Authorization: `Bearer ${session.accessToken}` } });
        if (active) { setUser(session.user); setToken(session.accessToken); }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Your session has expired.');
          router.replace('/login');
        }
      });
    return () => { active = false; };
  }, [router]);

  async function logout() {
    await apiRequest('/auth/web/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    router.replace('/login');
  }

  return <main className="shell"><p className="eyebrow">CLEAR ENERGY · GRID V2</p><h1>Workspace</h1>
    {error && <p className="form-error" role="alert">{error}</p>}
    {user ? <><p>Signed in as <strong>{user.displayName}</strong> · {user.role.name}</p><button onClick={() => void logout()}>Sign out</button></> : <p>Loading your session…</p>}
  </main>;
}
