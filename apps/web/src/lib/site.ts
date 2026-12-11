import type { Metadata } from 'next';

export const SITE_URL = 'https://remoteatrium.vercel.app';
export const SITE_NAME = 'RemoteAtrium';
export const HOME_TITLE = 'RemoteAtrium | Virtual Office for Remote Teams';
export const HOME_DESCRIPTION =
  'Give your remote team a shared floor plan in RemoteAtrium. See who is at their desk, knock on a private office, and join room audio or a shared whiteboard.';

export function publicPageMetadata(path: string, title: string, description: string): Metadata {
  const image = {
    url: '/brand/remoteatrium-social.png',
    width: 1200,
    height: 630,
    alt: 'RemoteAtrium — a virtual office for remote teams',
  };

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true, googleBot: { 'max-image-preview': 'large' } },
    openGraph: {
      type: 'website',
      url: path,
      siteName: SITE_NAME,
      title,
      description,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}
