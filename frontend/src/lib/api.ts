const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1';
let webRefreshInFlight: Promise<AuthResult> | null = null;

export type SessionUser = {
  id: string;
  email: string | null;
  phone: string | null;
  displayName: string;
  role: { key: string; name: string };
  grants?: Array<{ moduleKey: string; actions: string[]; scope: 'OWN' | 'TEAM' | 'ALL' }>;
  permissions: Array<{ pageKey: string; accessLevel: number }>;
};

export type AuthResult = { accessToken: string; user: SessionUser };

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null;
    throw new ApiError(body?.message ?? `Request failed (${response.status}).`, response.status);
  }
  return response.json() as Promise<T>;
}

export function refreshWebSession(): Promise<AuthResult> {
  if (!webRefreshInFlight) {
    webRefreshInFlight = apiRequest<AuthResult>('/auth/web/refresh', { method: 'POST' })
      .finally(() => { webRefreshInFlight = null; });
  }
  return webRefreshInFlight;
}
