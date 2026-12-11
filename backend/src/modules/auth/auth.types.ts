export interface AuthenticatedUser {
  id: string;
  email: string | null;
  phone: string | null;
  displayName: string;
  role: { key: string; name: string };
  permissions: Array<{ pageKey: string; accessLevel: number }>;
  sessionId: string;
  grants?: Array<{ moduleKey: string; actions: string[]; scope: 'OWN' | 'TEAM' | 'ALL' }>;
}

export interface AccessClaims {
  sub: string;
  sid: string;
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request { authUser?: AuthenticatedUser }
  }
}
