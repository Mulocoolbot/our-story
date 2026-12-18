import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Our Story — Architectural Memory Archive',
    short_name: 'Our Story',
    description:
      'Museum virtual 3D bergaya editorial minimalis untuk mengarsipkan kenangan dan perjalanan.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0E0D0C',
    theme_color: '#0E0D0C',
    orientation: 'landscape',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
