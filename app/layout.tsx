import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = { title: 'K3 Locações', icons: { icon: '/img/favicon.png' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
