'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CERTIFICATES, EMAIL, LINKS, RESUME } from '@/content';
import type { World } from '@/game/engine';
import { ANSWERS, NOTICES, quest, QUESTS, type Link, type QuestId } from '@/game/quests';
import { ui, type Panel } from '@/game/store';
import { Tune } from './Tune';
import { useUi } from './useUi';

// Panels that need the 3D code come after the planet has loaded, and then open at once
type Extras = typeof import('./Extras');
let extras: Extras | undefined;
const load = () => import('./Extras').then((m) => (extras = m));
export const warmUp = () => { load().catch(() => undefined); };
function Late({ what, world }: { what: keyof Extras; world: World }) {
  const [all, setAll] = useState(extras);
  const [lost, setLost] = useState(false);
  useEffect(() => { if (!all) load().then(setAll, () => setLost(true)); }, [all]);
  if (!all) return <p role="status">{lost ? 'This part did not load. Check your connection, close this and try again.' : 'One moment.'}</p>;
  const Part = all[what];
  return <Part world={world} />;
}

/** Parts of the world that may not be there. */
type Spare = { photo?: () => unknown; tint?: () => unknown; letters?: { has(char: string): boolean; readonly unlocked?: boolean } };
export const spare = (world: World) => world as unknown as Spare;

/** Everything but email opens in its own tab, so nobody loses their place on the planet. */
export function Links({ links }: { links: Link[] }) {
  return (
    <p className="links">
      {links.map((l, i) => { const away = /^(https?:|\/)/.test(l.href); return <a key={l.href} className={i ? 'btn' : 'btn main'} href={l.href} {...(away ? { target: '_blank', rel: 'noreferrer' } : {})}>{l.label}{away && <span className="sr"> (opens in a new tab)</span>}</a>; })}
    </p>
  );
}

/** A window in the style of whichever computer the planet is running on. */
export function Win({ title, onClose, modal, className = '', children }: { title: string; onClose: () => void; modal?: boolean; className?: string; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const [before] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    if (!modal) return;
    if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, [modal, before]);
  const trap = (e: React.KeyboardEvent) => {
    if (!modal || e.key !== 'Tab' || !box.current) return;
    const all = [...box.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, iframe')];
    const first = all[0], last = all[all.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last?.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };
  return (
    <section ref={box} className={`win ${className}`} role="dialog" aria-modal={modal || undefined} aria-label={title} tabIndex={-1} onKeyDown={trap}>
      <header className="bar"><h2>{title}</h2><button type="button" className="shut" onClick={onClose} aria-label={`Close ${title}`}><span aria-hidden="true">x</span></button></header>
      <div className="pane">{children}</div>
    </section>
  );
}

const AFTER: Partial<Record<NonNullable<Panel>, QuestId>> = { snake: 'arcade', easel: 'easel', robot: 'robot', radio: 'radio', stars: 'telescope', parrot: 'parrot', boat: 'boat' };
const shown = new Set<QuestId>();
export function closePanel() {
  const s = ui.get();
  const next = s.panel && AFTER[s.panel];
  const card = next && s.done.includes(next) && !shown.has(next) ? next : null;
  if (card) shown.add(card);
  ui.set({ panel: null, card });
}

export function Card({ id }: { id: QuestId }) {
  return <Win title={quest(id).card.name} className="card" onClose={() => ui.set({ card: null })}><Project id={id} /></Win>;
}

function Project({ id }: { id: QuestId }) {
  const { card } = quest(id);
  return (
    <>
      {card.shot && <img src={card.shot.src} width={card.shot.width} height={card.shot.height} alt={`${card.name}, the app`} />}
      <p>{card.text}</p>
      {card.built && <p className="faint">Made with {card.built}.</p>}
      {card.links.length > 0 && <Links links={card.links} />}
    </>
  );
}

export function Panels({ world }: { world: World }) {
  const { panel } = useUi();
  if (!panel) return null;
  const inside = {
    resume: <Resume />, log: <Log world={world} />, help: <Help world={world} />, board: <Board />, snake: <Snake world={world} />, easel: <Easel world={world} />, robot: <Robot world={world} />, cinema: <Cinema world={world} />, radio: <Radio world={world} />, stars: <Late what="Stars" world={world} />, parrot: <Late what="ParrotPanel" world={world} />, boat: <Late what="Boat" world={world} />,
  }[panel];
  const title = { resume: 'Résumé', log: 'Quests', help: 'How to play', board: 'Everything else', snake: 'Snake', easel: 'Paint', robot: 'Robot', cinema: 'The big screen', radio: 'Radio', stars: 'The telescope', parrot: 'The parrot', boat: 'A paper boat' }[panel];
  return <div className="shade" onPointerDown={(e) => { if (e.target === e.currentTarget) closePanel(); }}><Win key={panel} title={title} modal onClose={closePanel} className={`p-${panel}`}>{inside}</Win></div>;
}

function Resume() {
  const [copied, setCopied] = useState(false);
  useEffect(() => { ui.set({ resume: true }); }, []);
  return (
    <>
      <p className="lead">Main quest complete. I’m Manish Kakulde, an AI and computer vision engineer in Pune, B.Tech in Computer Science (AI and ML), 2026.</p>
      <p>I build AI that sees, talks and drives: a face reader I trained myself, a parrot with a language model for a brain, cars that learn by crashing, and Gemini apps that read medicines and long documents.</p>
      <p className="links">
        <a className="btn main" href={`/${RESUME}`} target="_blank" rel="noreferrer">Open the résumé (PDF)</a>
        <a className="btn" href={`mailto:${EMAIL}`}>Email me</a>
        <button type="button" className="btn" onClick={() => { navigator.clipboard?.writeText(EMAIL).then(() => setCopied(true), () => undefined); }}>{copied ? 'Address copied' : 'Copy my address'}</button>
      </p>
      <p className="links">{LINKS.map((l) => <a key={l.href} className="btn" href={l.href} target="_blank" rel="noreferrer">{l.label}</a>)}<a className="btn" href="/plain" target="_blank" rel="noreferrer">Everything on one plain page</a></p>
      <p className="faint">Certificates: {CERTIFICATES.join('; ')}.</p>
    </>
  );
}

const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
/** All 95 printable characters, with the ones picked up on the planet lit. */
function Found({ world }: { world: World }) {
  const { found } = useUi();
  const bag = spare(world).letters;
  return (
    <>
      <h3>Characters, {found} of {ASCII.length}</h3>
      <p className="faint">{found >= ASCII.length ? 'You found every character this planet is drawn with.' : 'Everything here is drawn with 95 characters. One of each is lying around somewhere.'}</p>
      {bag && <ul className="ascii" aria-hidden="true">{ASCII.map((c) => <li key={c} data-on={bag.has(c) || undefined}>{c === ' ' ? <small>space</small> : c}</li>)}</ul>}
    </>
  );
}

function Log({ world }: { world: World }) {
  const { done, resume, found } = useUi();
  const [sure, setSure] = useState(false);
  // a finished project opens right here, wherever on the planet you are
  const [open, setOpen] = useState<QuestId | null>(null);
  const [seen, setSeen] = useState<QuestId | null>(null);
  if (open) return <><p className="links"><button key="back" type="button" className="btn" autoFocus onClick={() => { setSeen(open); setOpen(null); }}>Back to the list</button></p><h3>{quest(open).card.name}</h3><Project id={open} /></>;
  return (
    <>
      <h3>Main quest</h3>
      <ul className="log"><Row ok={resume} task="Read the résumé" hint="Right in front of where you started. Everybody walks past it." go={() => world.travel('home')} /></ul>
      <h3>Side quests, {done.length} of {QUESTS.length}</h3>
      <ul className="log">{QUESTS.map((q) => <Row key={q.id} ok={done.includes(q.id)} task={q.task} hint={q.hint} go={() => world.travel(q.place)} card={done.includes(q.id) && q.id !== 'board' ? () => setOpen(q.id) : undefined} seen={seen === q.id} />)}</ul>
      <Found world={world} />
      {(resume || done.length > 0 || found > 0) && (
        <div className="again">
          <p className="faint" role="status">{sure ? 'This clears your quests, characters, painting and star name in this browser.' : 'Your progress is saved in this browser.'}</p>
          <p className="links">
            <button type="button" className={sure ? 'btn main' : 'btn'} onClick={() => (sure ? world.startOver() : setSure(true))}>{sure ? 'Yes, start over' : 'Start over'}</button>
            {sure && <button type="button" className="btn" onClick={() => setSure(false)}>Keep my progress</button>}
          </p>
        </div>
      )}
    </>
  );
}
function Row({ ok, task, hint, go: travel, card, seen }: { ok: boolean; task: string; hint: string; go: () => void; card?: () => void; seen?: boolean }) {
  return (
    <li data-ok={ok || undefined}>
      <span className="tick" aria-hidden="true">{ok ? 'x' : ''}</span>
      <span><b>{task}</b>{ok && <span className="sr"> (done)</span>}<br /><span className="faint">{hint}</span></span>
      {card ? <button type="button" className="btn" autoFocus={seen} onClick={card} aria-label={`Show it: ${task}`}>Show it</button> : null}
      <button type="button" className="btn" onClick={travel} aria-label={`Take me there: ${task}`}>Take me there</button>
    </li>
  );
}

function Help({ world }: { world: World }) {
  const { touch, found } = useUi();
  const { photo, tint, letters } = spare(world);
  const green = !!tint && (letters?.unlocked ?? found >= 10);
  return (
    <>
      {touch ? (
        <ul className="keys"><li><b>Run</b> with the stick, or tap a spot to walk there</li><li><b>Look around</b> by dragging the picture</li><li><b>Jump</b> and <b>do things</b> with the buttons on the right</li></ul>
      ) : (
        <ul className="keys">
          <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrow keys to run, or click a spot to walk there</li>
          <li><kbd>Space</kbd> to jump</li><li><kbd>E</kbd> to do whatever is in front of you</li><li>Drag to look around</li><li><kbd>H</kbd> to honk</li><li><kbd>Q</kbd> for the quest list, which can also take you places</li><li><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> for Linux, Mac and Windows</li><li><kbd>M</kbd> for sound</li>
          {photo && <li><kbd>P</kbd> to save a picture of the view and copy it as plain text</li>}
          {green && <li><kbd>T</kbd> for green or amber letters, like an old screen</li>}
          <li><b>Gamepad:</b> left stick to run, right stick to look, <kbd>A</kbd> to jump, <kbd>X</kbd> to do things, <kbd>B</kbd> to go back, <kbd>Start</kbd> for the quest list</li>
        </ul>
      )}
      {(photo || green) && (
        <p className="links">
          {photo && <button type="button" className="btn" onClick={() => { closePanel(); spare(world).photo?.(); }}>Take a picture</button>}
          {green && <button type="button" className="btn" onClick={() => spare(world).tint?.()}>Change the letter colour</button>}
        </p>
      )}
      <Late what="Letters" world={world} />
      <p>Nothing here is recorded footage. The planet is a 3D scene, and in Linux mode each little square of it is a real ASCII character, chosen for its shape many times a second.</p>
      <p className="links"><a className="btn" href="/plain" target="_blank" rel="noreferrer">Everything on one plain page</a><a className="btn" href="https://github.com/manishpatil55/manishpatil55.github.io" target="_blank" rel="noreferrer">See the code</a></p>
    </>
  );
}

const Board = () => <ul className="notices">{NOTICES.map((n) => <li key={n.name}><a href={n.href} target="_blank" rel="noreferrer">{n.name}</a><p>{n.text}</p></li>)}</ul>;

function Robot({ world }: { world: World }) {
  const [said, setSaid] = useState({ text: 'Hello. I have five answers. Pick a question.', n: 0 });
  const [upTo, setUpTo] = useState(0);
  const { calm } = useCalm();
  useEffect(() => {
    if (calm) { setUpTo(said.text.length); return; }
    setUpTo(0);
    const t = window.setInterval(() => setUpTo((k) => { if (k >= said.text.length) { clearInterval(t); return k; } if (k % 5 === 0) world.band.fx('talk'); return k + 1; }), 22);
    world.props.robot.talk = said.text.length * 0.024;
    return () => clearInterval(t);
  }, [said, world, calm]);
  return (
    <>
      <p className="speech" aria-live="polite"><span className="sr">{said.text}</span><span aria-hidden="true">{said.text.slice(0, upTo)}<i className="ghost">{said.text.slice(upTo)}</i></span></p>
      <ul className="asks">{ANSWERS.map((a, i) => <li key={a.ask}><button type="button" className="btn" onClick={() => { setSaid({ text: a.say, n: i + 1 }); world.finish('robot'); }}>{a.ask}</button></li>)}</ul>
    </>
  );
}
function useCalm() { return { calm: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches }; }

function Cinema({ world }: { world: World }) {
  const { camera } = useUi();
  const note = { blocked: 'The browser blocked the camera. Allow it from the address bar, then try again.', missing: 'No camera found on this device.', failed: 'The camera could not start.', off: '', asking: 'Waiting for your permission.', on: '' }[camera];
  return (
    <>
      <p>Turn on your camera and you become the film, on a screen ten metres wide. FER, the face reader I trained, writes what each face looks like right on the picture. Bring friends: it follows up to four.</p>
      <p className="faint">The picture stays on this device. The first time, your browser downloads the face reader, about 22 MB. Walk away and the camera turns off.</p>
      {note && <p role="status">{note}</p>}
      <p className="links"><button type="button" className="btn main" disabled={camera === 'asking'} onClick={() => world.openCamera()}>Turn on my camera</button><button type="button" className="btn" onClick={closePanel}>Not today</button></p>
    </>
  );
}

function Radio({ world }: { world: World }) {
  const { music, done, sound } = useUi();
  const [play, setPlay] = useState(false);
  const id = music.kind === 'track' ? music.track.url?.match(/track\/([A-Za-z0-9]+)/)?.[1] : undefined;
  return (
    <>
      <h3>On my Spotify</h3>
      <Tune size="large" />
      {music.kind === 'track' && id && !play && <p className="links"><button type="button" className="btn main" onClick={() => { setPlay(true); world.sound(false); }}>Play it here</button>{music.track.url && <a className="btn" href={music.track.url} target="_blank" rel="noreferrer">Open in Spotify<span className="sr"> (opens in a new tab)</span></a>}</p>}
      {music.kind === 'track' && id && play && <iframe title={`Spotify player: ${music.track.title}`} src={`https://open.spotify.com/embed/track/${id}`} height={152} allow="encrypted-media; autoplay" loading="lazy" />}
      {music.kind === 'off' && <p>No signal from Spotify right now. It comes back here by itself. Until then, the planet has its own band.</p>}
      <h3>The planet’s band</h3>
      <p>{done.length === 0 ? 'One lonely guitar. Every side quest you finish adds an instrument.' : `A guitar, plus ${list(QUESTS.filter((q) => done.includes(q.id)).map((q) => q.plays))}.${done.length < QUESTS.length ? ` ${QUESTS.length - done.length} still to find.` : ''}`}</p>
      <p className="links"><button type="button" className="btn" onClick={() => world.sound(!sound)}>{sound ? 'Turn the sound off' : 'Turn the sound on'}</button></p>
    </>
  );
}
const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

// -------------------------------------------------------------------- Snake

const W = 22, H = 14;
type Cell = [number, number];
function Snake({ world }: { world: World }) {
  const { touch, done } = useUi();
  const [frame, setFrame] = useState<{ body: Cell[]; food: Cell; over: boolean; score: number }>({ body: [[8, 7], [7, 7], [6, 7]], food: [15, 7], over: false, score: 0 });
  const dir = useRef<Cell>([1, 0]);
  const queue = useRef<Cell[]>([]);
  const [run, setRun] = useState(0);
  const turn = (x: number, y: number) => { const last = queue.current[queue.current.length - 1] ?? dir.current; if (last[0] !== -x || last[1] !== -y) queue.current.push([x, y]); };
  useEffect(() => {
    let body: Cell[] = [[8, 7], [7, 7], [6, 7]], food: Cell = [15, 7], score = 0;
    dir.current = [1, 0];
    queue.current = [];
    setFrame({ body, food, over: false, score });
    const t = window.setInterval(() => {
      dir.current = queue.current.shift() ?? dir.current;
      const head: Cell = [body[0][0] + dir.current[0], body[0][1] + dir.current[1]];
      if (head[0] < 0 || head[1] < 0 || head[0] >= W || head[1] >= H || body.slice(0, -1).some((b) => b[0] === head[0] && b[1] === head[1])) {
        clearInterval(t);
        world.band.fx('no');
        setFrame({ body, food, over: true, score });
        return;
      }
      const ate = head[0] === food[0] && head[1] === food[1];
      body = [head, ...(ate ? body : body.slice(0, -1))];
      if (ate) {
        score++;
        world.band.fx('eat');
        do food = [Math.floor(Math.random() * W), Math.floor(Math.random() * H)]; while (body.some((b) => b[0] === food[0] && b[1] === food[1]));
        if (score === 5) world.finish('arcade');
      }
      setFrame({ body, food, over: false, score });
    }, 125);
    return () => clearInterval(t);
  }, [run, world]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = ({ ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] } as Record<string, Cell>)[e.code];
      if (k && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); turn(k[0], k[1]); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  const from = useRef<Cell | null>(null);
  const rows = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => {
    const i = frame.body.findIndex((b) => b[0] === x && b[1] === y);
    if (i === 0) return <i key={x} className="s-head">{frame.over ? 'X' : '@'}</i>;
    if (i > 0) return <i key={x} className="s-body">{'manish'[(i - 1) % 6]}</i>;
    return frame.food[0] === x && frame.food[1] === y ? <i key={x} className="s-food">*</i> : <i key={x}>.</i>;
  }));
  return (
    <>
      <div className="snake" role="img" aria-label={`Snake, score ${frame.score}`}
        onPointerDown={(e) => { from.current = [e.clientX, e.clientY]; }}
        onPointerMove={(e) => { if (!from.current) return; const dx = e.clientX - from.current[0], dy = e.clientY - from.current[1]; if (Math.hypot(dx, dy) < 22) return; if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0); else turn(0, Math.sign(dy)); from.current = [e.clientX, e.clientY]; }}
        onPointerUp={() => { from.current = null; }}>
        {rows.map((r, y) => <div key={y}>{r}</div>)}
      </div>
      <p className="score"><b>{frame.score}</b> eaten. {done.includes('arcade') ? 'Quest done. Keep going if you like.' : 'Five finishes the quest.'}</p>
      {frame.over ? <p className="links"><button type="button" className="btn main" autoFocus onClick={() => setRun(run + 1)}>Play again</button></p> : <p className="faint">{touch ? 'Swipe on the board to turn.' : 'Arrow keys or WASD to turn.'}</p>}
    </>
  );
}

// -------------------------------------------------------------------- painting

const PAINTS = [['Ink', '#2a1f3d'], ['Pink', '#ff3d7f'], ['Marigold', '#ffb000'], ['Peacock', '#1fa9bd'], ['Green', '#3fbf5f'], ['Red', '#f0452f'], ['Paper', '#fff3d9']] as const;
function Easel({ world }: { world: World }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [color, setColor] = useState<string>(PAINTS[1][1]);
  const [size, setSize] = useState(9);
  const last = useRef<[number, number] | null>(null);
  const [touched, setTouched] = useState(false);
  const wipe = () => { const c = canvas.current!.getContext('2d')!; c.fillStyle = '#fff3d9'; c.fillRect(0, 0, 512, 368); };
  useEffect(() => {
    wipe();
    try { const s = localStorage.getItem('side-quests-painting'); if (s) { const i = new Image(); i.onload = () => canvas.current?.getContext('2d')?.drawImage(i, 0, 0, 512, 368); i.src = s; } } catch { /* fine without it */ }
  }, []);
  const at = (e: React.PointerEvent): [number, number] => { const r = canvas.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 512, ((e.clientY - r.top) / r.height) * 368]; };
  const line = (e: React.PointerEvent) => {
    if (!last.current) return;
    const c = canvas.current!.getContext('2d')!, p = at(e);
    c.strokeStyle = color; c.lineWidth = size * 2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(...last.current); c.lineTo(p[0] + 0.01, p[1]); c.stroke();
    last.current = p;
    setTouched(true);
  };
  const hang = () => {
    const small = document.createElement('canvas');
    small.width = 256; small.height = 184;
    small.getContext('2d')!.drawImage(canvas.current!, 0, 0, 256, 184);
    const url = small.toDataURL('image/png');
    try { localStorage.setItem('side-quests-painting', url); } catch { /* it still hangs for this visit */ }
    world.hangPainting(url);
    world.finish('easel');
    closePanel();
  };
  return (
    <>
      <canvas ref={canvas} className="paper" width={512} height={368} aria-label="Your canvas. Draw with a mouse, pen or finger."
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = at(e); line(e); }} onPointerMove={line} onPointerUp={() => { last.current = null; }} onPointerCancel={() => { last.current = null; }} />
      <div className="paints" role="group" aria-label="Paint colour">{PAINTS.map(([n, c]) => <button key={c} type="button" aria-label={n} aria-pressed={c === color} style={{ background: c }} onClick={() => setColor(c)} />)}</div>
      <p className="links">
        <button type="button" className="btn main" disabled={!touched} onClick={hang}>Hang it on the easel</button>
        <button type="button" className="btn" onClick={() => setSize(size === 9 ? 20 : size === 20 ? 4 : 9)}>Brush: {size === 9 ? 'medium' : size === 20 ? 'fat' : 'thin'}</button>
        <button type="button" className="btn" onClick={wipe}>Start over</button>
      </p>
    </>
  );
}
