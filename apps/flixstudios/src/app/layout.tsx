import type { Metadata } from 'next';
import { Geist } from 'next/font/google';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist-sans' });

export const metadata: Metadata = {
  title: 'FlixStudios — Independent Technology Company',
  description:
    'FlixStudios is an independent technology company creating thoughtful digital products and experiences for the next generation. Creators of ECHO.',
  openGraph: {
    title: 'FlixStudios — We build what comes next.',
    description:
      'Independent technology company creating thoughtful digital products. Flagship product: ECHO.',
    url: 'https://flixstudios.in',
    siteName: 'FlixStudios',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={geist.variable}>
      <body className="min-h-screen bg-[#F7F7F5] text-[#151515]">{children}</body>
    </html>
  );
}
