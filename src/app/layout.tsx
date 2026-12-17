import type { Metadata, Viewport } from 'next';
import {
  Dancing_Script,
  Instrument_Serif,
  Inter,
  JetBrains_Mono,
  Pinyon_Script,
  Playfair_Display,
} from 'next/font/google';
import './globals.css';

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  variable: '--font-instrument-serif',
  display: 'swap',
});

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-playfair-display',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const pinyonScript = Pinyon_Script({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-calligraphy',
  display: 'swap',
});

const dancingScript = Dancing_Script({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-handwriting',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#0E0D0C',
};

export const metadata: Metadata = {
  title: 'Our Story — Mulo & Windy',
  description:
    'An intimate 3D editorial architectural museum archiving memories and moments of Mulo & Windy.',
  openGraph: {
    title: 'Our Story — Mulo & Windy',
    description:
      'An intimate 3D editorial architectural museum archiving memories and moments of Mulo & Windy.',
    type: 'website',
    images: [
      {
        url: '/brand/og-cover.jpg',
        width: 1600,
        height: 900,
        alt: 'Our Story — Mulo & Windy',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Our Story — Mulo & Windy',
    description:
      'An intimate 3D editorial architectural museum archiving memories and moments of Mulo & Windy.',
    images: ['/brand/og-cover.jpg'],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Our Story',
  },
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    apple: '/icon.svg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${instrumentSerif.variable} ${playfairDisplay.variable} ${inter.variable} ${jetbrainsMono.variable} ${pinyonScript.variable} ${dancingScript.variable}`}
    >
      <body className="min-h-screen overflow-x-hidden bg-gallery-stone font-sans text-charcoal-ink antialiased">
        {children}
      </body>
    </html>
  );
}
