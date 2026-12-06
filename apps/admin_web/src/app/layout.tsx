import type { Metadata } from 'next';
import '@tournament/design-system/tokens.css';
import './globals.css';
import { MikaSecretaryWidget } from '../components/assistant/MikaSecretaryWidget';
import { HorizontalBarScroller } from '../components/common/HorizontalBarScroller';

export const metadata: Metadata = {
  title: 'Tournament Admin',
  description: 'Tournament Platform administration',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800;900&family=Space+Grotesk:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {children}
        <HorizontalBarScroller />
        <MikaSecretaryWidget />
      </body>
    </html>
  );
}

