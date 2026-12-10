import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Commonfloor — Virtual Office for Remote Companies',
  description:
    'A persistent spatial virtual office where remote teams work side-by-side with 3D & 2D floor plans, room-isolated live audio, door knocking, role-based access, shared whiteboards, and social break spaces.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans text-ink-900 bg-paper-100 antialiased overflow-x-clip selection:bg-ink-900 selection:text-paper-50">
        {children}
      </body>
    </html>
  );
}
