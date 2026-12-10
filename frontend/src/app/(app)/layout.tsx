import { AppShell } from '@/components/app-shell';
import '../app-shell.css';

export default function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
