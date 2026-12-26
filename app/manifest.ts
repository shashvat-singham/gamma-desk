// The web app manifest, which gives the site its name and icon wherever it is listed.

import type { MetadataRoute } from 'next';
import { SITE_LINE, SITE_NAME } from '../lib/site.ts';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: SITE_LINE,
    start_url: '/',
    display: 'standalone',
    background_color: '#0e0f13',
    theme_color: '#0e0f13',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
