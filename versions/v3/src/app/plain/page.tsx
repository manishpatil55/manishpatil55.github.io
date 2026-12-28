import type { Metadata } from 'next';
import './plain.css';
import { CERTIFICATES, EMAIL, LINKS, PROJECTS, RESUME, type Project } from '@/content';
import { NOTICES } from '@/game/quests';
import drug from '@/shots/drug-detect.webp';

const BASE = drug.src.split('/_next')[0];
const title = 'Manish Kakulde, on one plain page';
const description = 'AI engineer in Pune. A driver that teaches itself to race, a face reader, a parrot with a language model in her head, and more, with links to all of it.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/plain' },
  openGraph: { title, description, type: 'website', url: '/plain' },
  twitter: { card: 'summary_large_image', title, description },
};

const PAINT = ['marigold', 'rose', 'teal'];
const more = PROJECTS.slice(3);
const elsewhere = NOTICES.filter((n) => !PROJECTS.some((p) => p.name === n.name));

function Entry({ project: p, paint }: { project: Project; paint?: string }) {
  return (
    <li className={paint && `panel ${paint}`}>
      {p.shot && <img src={p.shot.image.src} width={p.shot.image.width} height={p.shot.image.height} alt={p.shot.alt} loading={paint === PAINT[0] ? 'eager' : 'lazy'} />}
      <div>
        <h3>{p.name}</h3>
        <p>{p.what}</p>
        <p className="built">{p.built}.</p>
        <p className="ways">{p.links.map((l) => <a key={l.href} href={l.href}>{l.label}<span className="sr"> ({p.name})</span></a>)}</p>
      </div>
    </li>
  );
}

export default function PlainPage() {
  return (
    <main className="plain">
      <div className="fringe" aria-hidden="true" />
      <header>
        <h1>Manish Kakulde</h1>
        <p className="intro">I teach computers to see, talk and drive. I’m an AI and computer vision engineer in Pune, with a B.Tech in Computer Science (AI and ML), 2026, from G H Raisoni in Jalgaon.</p>
        <p className="ways">
          <a href={`${BASE}/${RESUME}`}>Résumé (PDF)</a>
          <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          {LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
        </p>
        <p className="other">This is the calm version. <a href={`${BASE}/`}>The other one is a planet you can run around.</a></p>
      </header>

      <section>
        <h2>Start with these three</h2>
        <ul className="panels">{PROJECTS.slice(0, 3).map((p, i) => <Entry key={p.name} project={p} paint={PAINT[i]} />)}</ul>
      </section>

      <section>
        <h2>More projects</h2>
        <ul className="work">{more.filter((p) => p.shot).map((p) => <Entry key={p.name} project={p} />)}</ul>
        <ul className="work short">{more.filter((p) => !p.shot).map((p) => <Entry key={p.name} project={p} />)}</ul>
      </section>

      <section>
        <h2>Smaller and older</h2>
        <dl>{elsewhere.map((n) => <div key={n.name}><dt><a href={n.href}>{n.name}</a></dt><dd>{n.text}</dd></div>)}</dl>
      </section>

      <div className="pair">
        <section>
          <h2>Certificates</h2>
          <ul className="certs">{CERTIFICATES.map((c) => <li key={c}>{c}</li>)}</ul>
        </section>
        <section>
          <h2>Away from work</h2>
          <p>Drawing, GTA, Minecraft, anime, music, and a standing plan to end up somewhere near a rocket.</p>
        </section>
      </div>

      <footer>
        <p>The planet is built with three.js and a text renderer written for this site. Fonts: Anek by Ek Type, JetBrains Mono, ChicagoFLF by Robin Casady, and <a href="https://fontstruct.com/fontstructions/show/1384746">MS Sans Serif by lou</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>).</p>
      </footer>
    </main>
  );
}
