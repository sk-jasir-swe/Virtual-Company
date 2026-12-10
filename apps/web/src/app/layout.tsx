import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Commonfloor — Virtual Office for Remote Companies',
  description:
    'A persistent spatial virtual office where remote teams work side-by-side with room-isolated live audio, door knocking, role-based access, and social break spaces.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans text-ink-900 bg-paper-100 antialiased overflow-x-clip selection:bg-ink-900 selection:text-paper-50">
        {children}
      </body>
    </html>
  );
}
