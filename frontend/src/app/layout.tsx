import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Grid V2 | Clear Energy', description: 'Clear Energy operations platform' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
