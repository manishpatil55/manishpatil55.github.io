import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource-variable/jetbrains-mono/index.css';

const title = 'Manish Kakulde, side quests';
const description =
  'A small planet you can run around, drawn live in text characters. Almost every building is something Manish Kakulde made: cars that teach themselves to race, a parrot with a language model in her head, and more AI.';

export const metadata: Metadata = {
  metadataBase: new URL('https://manishpatil55.github.io'),
  title,
  description,
  openGraph: { title, description, type: 'website', url: '/' },
  twitter: { card: 'summary_large_image', title, description },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#14122b' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
