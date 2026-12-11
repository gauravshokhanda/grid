'use client';
import { useAppSession } from './app-shell';
import { canAction } from '@/lib/permissions';
export function Permission({ module, action, children }: { module: string; action: string; children: React.ReactNode }) {
  const session = useAppSession();
  return canAction(session?.user, module, action) ? <>{children}</> : null;
}
