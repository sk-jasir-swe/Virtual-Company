import type { MetadataRoute } from 'next';
import { SITE_NAME } from '@/lib/site';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — Virtual Office`,
    short_name: SITE_NAME,
    description: 'Audio-first virtual office with 3D/2D floor plans, room chat, and built-in HRMS.',
    start_url: '/login',
    display: 'standalone',
    background_color: '#f4f1ea',
    theme_color: '#171614',
    icons: [
      {
        src: '/brand/remoteatrium.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
      {
        src: '/brand/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  };
}
