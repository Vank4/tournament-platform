import type { Metadata } from 'next';
import '@tournament/design-system/tokens.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Tournament Operator',
  description: 'Tournament Platform mission control',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}

