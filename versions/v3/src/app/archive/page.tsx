import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Manish Kakulde', robots: { index: false } };

/** The old archive address now leads to the plain page, which lists every project. */
export default function ArchivePage() {
  return (
    <main style={{ padding: 40, font: '18px/1.5 system-ui' }}>
      <meta httpEquiv="refresh" content="0; url=./plain" />
      <p>The project list has moved. <a href="./plain">See my projects</a></p>
    </main>
  );
}
