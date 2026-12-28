'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { World } from '@/game/engine';
import { listen } from '@/game/music';
import { quest, QUESTS } from '@/game/quests';
import type { Look } from '@/game/screen';
import { ui } from '@/game/store';
import { RESUME } from '@/content';
import { Card, closePanel, Panels, spare, warmUp } from './Panels';
import { gamepad } from './gamepad';
import { Tune } from './Tune';
import { useUi } from './useUi';

const LOOKS: { id: Look; name: string }[] = [{ id: 'linux', name: 'Linux' }, { id: 'mac', name: 'Mac' }, { id: 'windows', name: 'Windows' }];

export default function Game() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const speech = useRef<HTMLDivElement>(null);
  const world = useRef<World | null>(null);
  const [ready, setReady] = useState<World | null>(null);
  const [broken, setBroken] = useState(false);
  const [sound, setSound] = useState(true);
  const [hint, setHint] = useState<'on' | 'going' | 'gone'>('on');
  const s = useUi();
  // once you have moved, the hint stays a moment longer and then fades
  const moved = useCallback(() => setHint((h) => (h === 'on' ? 'going' : h)), []);
  useEffect(() => { if (hint !== 'going') return; const t = window.setTimeout(() => setHint('gone'), 2600); return () => clearTimeout(t); }, [hint]);

  useEffect(() => {
    let gone = false;
    const stops: (() => void)[] = [];
    const root = canvas.current!;
    ui.set({ touch: matchMedia('(pointer: coarse)').matches });
    (async () => {
      const [{ World: Make }, { Screen }] = await Promise.all([import('@/game/engine'), import('@/game/screen')]);
      await Promise.all([Screen.fonts(), document.fonts.load('900 60px "Anek Latin Variable"').catch(() => undefined)]);
      if (gone) return;
      let w: World;
      try { w = new Make(root); } catch { setBroken(true); return; }
      world.current = w;
      const size = () => w.resize(innerWidth, innerHeight);
      size();
      addEventListener('resize', size);
      stops.push(() => { removeEventListener('resize', size); w.dispose(); world.current = null; });
      ui.set({ phase: 'title' });
      w.run();
      stops.push(gamepad(w));
      setReady(w);
      warmUp();
      stops.push(listen((music) => { ui.set({ music }); w.setArt(music.kind === 'track' ? music.track.art : undefined); }));
      if (process.env.NODE_ENV !== 'production') Object.assign(window, { w, ui });
    })().catch(() => { if (!gone) setBroken(true); });
    return () => { gone = true; stops.forEach((f) => f()); };
  }, []);

  const start = useCallback(() => { world.current?.play(sound); canvas.current?.focus({ preventScroll: true }); }, [sound]);

  // the keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const w = world.current, u = ui.get();
      if (!w || e.metaKey || e.ctrlKey || e.altKey || u.phase !== 'play') return;
      if (e.code === 'Escape') { if (u.panel) closePanel(); else if (u.card) ui.set({ card: null }); else if (u.rocket) w.leaveRocket(); return; }
      if (u.panel || (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]')) return;
      // a button reached with Tab keeps its own Space and Enter
      const el = document.activeElement as HTMLElement | null;
      const mine = !el?.closest('a, button') || !el.matches(':focus-visible');
      if (/^(Key[WASD]|Arrow|Space|Enter)/.test(e.code) && mine) { e.preventDefault(); if (el?.closest('a, button')) el.blur(); }
      if (e.code === 'Space' || e.code === 'Enter' ? mine : true) w.key(e.code, true);
      if (e.repeat) return;
      if (e.code === 'Space' && mine) w.jump();
      if (e.code === 'KeyE' || (e.code === 'Enter' && mine)) w.act();
      if (e.code === 'KeyH') w.honk();
      if (e.code === 'KeyQ') ui.set({ panel: 'log', card: null });
      if (e.code === 'KeyM') w.sound(!u.sound);
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') w.resizeLetters(-1);
      if (e.code === 'Equal' || e.code === 'NumpadAdd') w.resizeLetters(1);
      if (e.code === 'KeyP') spare(w).photo?.();
      if (e.code === 'KeyT') spare(w).tint?.();
      const n = { Digit1: 'linux', Digit2: 'mac', Digit3: 'windows' }[e.code] as Look | undefined;
      if (n) w.setLook(n);
      if (/^(Key[WASD]|Arrow)/.test(e.code)) moved();
    };
    const up = (e: KeyboardEvent) => world.current?.key(e.code, false);
    const blur = () => world.current?.release();
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', blur);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); };
  }, [moved]);

  // the picture: drag to look, click or tap to walk
  useEffect(() => {
    const el = canvas.current!;
    let id = -1, x = 0, y = 0, far = 0, trail = 0;
    const down = (e: PointerEvent) => { if (id >= 0) return; id = e.pointerId; x = e.clientX; y = e.clientY; far = 0; el.setPointerCapture(id); (document.activeElement as HTMLElement | null)?.blur?.(); };
    const move = (e: PointerEvent) => {
      const w = world.current;
      if (e.pointerId === id) {
        const dx = e.clientX - x, dy = e.clientY - y;
        far += Math.hypot(dx, dy);
        if (far > 7 && ui.get().phase === 'play') w?.look(dx, dy);
        x = e.clientX; y = e.clientY;
      } else if (e.pointerType === 'mouse' && ui.get().phase === 'title' && performance.now() - trail > 170) { trail = performance.now(); w?.ripple(e.clientX, e.clientY, 0.5); }
    };
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; if (far <= 7 && e.type === 'pointerup') { world.current?.tap(e.clientX, e.clientY); moved(); } };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
  }, [moved]);

  useEffect(() => { const w = world.current; if (w) { w.tagAction = action.current; w.tagSay = speech.current; } });

  const playing = s.phase === 'play';
  const quiet = !!s.panel;
  const mine = s.say?.who === 'You';
  const steering = playing && !quiet && !s.rocket;
  return (
    <main className="game" data-look={s.look} data-phase={s.phase} data-touch={s.touch || undefined} data-card={(steering && !!s.card) || undefined}>
      <canvas ref={canvas} className="world" tabIndex={-1} aria-label="A small planet drawn in text characters. The places on it lead to Manish’s projects." />

      {!playing && (
        <div className="title">
          <h1>Manish Kakulde</h1>
          <p>I teach computers to see, talk and drive. This is my portfolio, and it is also a small planet. Run around it and find the things I’ve made.</p>
          {broken ? (
            <>
              <p>This browser can’t draw the planet, but everything is on the plain page too.</p>
              <p className="links"><a className="btn main" href="/plain">Read the plain page</a></p>
            </>
          ) : (
            <p className="links">
              <button type="button" className="btn main" onClick={start} disabled={!ready}>{!ready ? 'Drawing the planet' : s.done.length ? 'Carry on' : 'Play'}</button>
              <button type="button" className="btn" onClick={() => setSound(!sound)}>Sound: {sound ? 'on' : 'off'}</button>
            </p>
          )}
          <p className="skip">In a hurry? <a href={`/${RESUME}`}>Open my résumé</a> or <a href="/plain">read one plain page</a>.</p>
        </div>
      )}

      {playing && ready && (
        <>
          <div className="hud" inert={quiet}>
            <Quests />
            <div className="tools">
              <div className="looks" role="group" aria-label="Computer">{LOOKS.map((l) => <button key={l.id} type="button" className="btn" aria-pressed={s.look === l.id} onClick={() => ready.setLook(l.id)}>{l.name}</button>)}</div>
              <button type="button" className="btn" onClick={() => ready.sound(!s.sound)}>Sound: {s.sound ? 'on' : 'off'}</button>
              <button type="button" className="btn" onClick={() => ui.set({ panel: 'help', card: null })}>Help</button>
            </div>
            {!quiet && <Toast />}
          </div>

          <button ref={action} type="button" className="act" hidden={!s.action || s.driving || quiet} onClick={() => ready.act()}>{!s.touch && <kbd>E</kbd>}{s.action}</button>
          <div ref={speech} className="say" hidden={!s.say || mine} role="status">{s.say && !mine && <><b>{s.say.who}</b><p>{s.say.text}</p></>}</div>

          {!s.rocket && (
            <div className="dock" inert={quiet}>
              <div className="corner"><Tune /></div>
              <div className="lines">
                <p className="mine" role="status">{mine && s.say?.text}</p>
                {s.camera === 'on' && <p className="hint">{s.feeling ? <span>FER reads: <b>{s.feeling}</b></span> : 'You are on the big screen.'} <button type="button" className="btn" onClick={() => ready.shutCamera()}>Turn my camera off</button></p>}
                {s.driving && !s.touch && s.camera !== 'on' && <p className="hint"><span><kbd>E</kbd> to get out. <kbd>H</kbd> to honk.</span></p>}
                {hint !== 'gone' && !s.card && !s.driving && s.camera !== 'on' && <p className="hint first" data-going={hint === 'going' || undefined}>{s.touch ? 'Use the stick to run, or tap somewhere to walk there.' : <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows to run. <kbd>Space</kbd> to jump. Drag to look, click to walk.</span>}</p>}
              </div>
            </div>
          )}

          {s.rocket && <Booster world={ready} />}
          {s.touch && steering && !s.card && <Pad world={ready} />}
          {steering && s.card && <Card key={s.card} id={s.card} />}
          {quiet && <Toast />}
          <Panels world={ready} />
        </>
      )}
      {s.booting && <Boot look={s.booting} />}
    </main>
  );
}

/** The main quest nobody does first, and an arrow to the nearest side quest. */
function Quests() {
  const { resume, done, next, found, run } = useUi();
  const q = next && quest(next.id);
  // the bar is measured against the most time this run has had
  const most = useRef(1);
  most.current = run ? Math.max(most.current, run.left) : 1;
  if (run) {
    const left = Math.max(0, Math.ceil(run.left)), n = Math.ceil((Math.max(0, run.left) / most.current) * 20);
    return (
      <div className="quests running" role="group" aria-label={`Chai run. ${run.done} of ${run.of} cups delivered. Next door: ${run.to}.`}>
        <span className="main-quest"><b>Chai run</b></span>
        <span className="count"><b>{run.done}</b> of {run.of} cups</span>
        <span className="time" data-low={left <= 10 || undefined}><span className="fuse" aria-hidden="true">[<b>{'#'.repeat(n)}</b>{'.'.repeat(20 - n)}]</span><b className="far">{left} s</b></span>
        <Way turn={run.turn} what={run.to} metres={run.metres} />
      </div>
    );
  }
  return (
    <button type="button" className="quests" onClick={() => ui.set({ panel: 'log', card: null })} aria-label={`Quests. Main quest: read the résumé, ${resume ? 'done' : 'not done'}. ${done.length} of ${QUESTS.length} side quests done.${found ? ` ${found} of 95 characters found.` : ''}${q ? ` Nearest: ${q.task}.` : ''}`}>
      <span className="main-quest" data-ok={resume || undefined}><i aria-hidden="true">{resume ? 'x' : ''}</i>Read the résumé</span>
      <span className="count"><b>{done.length}</b> of {QUESTS.length} side quests</span>
      {found > 0 && <span className="found"><b>{found}</b> of 95 characters</span>}
      {q && <Way turn={next.turn} what={q.task} metres={next.metres} />}
    </button>
  );
}

const Way = ({ turn, what, metres }: { turn: number; what: string; metres: number }) => <span className="next"><i className="way" aria-hidden="true" style={{ transform: `rotate(${turn}deg)` }}><span>^</span></i><span className="what">{what}</span><span className="far">{Math.round(metres)} m</span></span>;

function Toast() {
  const { toast, panel } = useUi();
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => ui.set({ toast: null }), 5200); return () => clearTimeout(t); }, [toast]);
  if (!toast) return <div className="toast" role="status" hidden />;
  return <div className="toast" role="status" data-panel={!!panel || undefined}><b>{toast.title}</b><p>{toast.text}</p></div>;
}

function Booster({ world }: { world: World }) {
  const { rocket, touch } = useUi();
  if (!rocket) return null;
  const { state, height, speed, fuel } = rocket;
  const hold = (on: boolean) => world.key('Thrust', on);
  return (
    <div className="booster">
      {state === 'fall' ? (
        <>
          <dl><div><dt>Height</dt><dd>{height} m</dd></div><div data-bad={speed > 5 || undefined}><dt>Falling at</dt><dd>{speed} m/s</dd></div><div><dt>Fuel</dt><dd><meter min={0} max={1} low={0.25} value={fuel} aria-label="Fuel" /></dd></div></dl>
          <p>Touch down at 5 m/s or slower. {touch ? '' : <>Hold <kbd>Space</kbd> to burn.</>}</p>
          <button type="button" className="btn main burn" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); hold(true); }} onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)} onContextMenu={(e) => e.preventDefault()}>Hold to burn</button>
        </>
      ) : state === 'landed' ? (
        <><p><b>The booster is home.</b> It touched down at {Math.max(0, speed)} m/s.</p><p className="links"><button type="button" className="btn main" autoFocus onClick={() => { world.leaveRocket(); ui.set({ card: 'rocket' }); }}>Nice</button><button type="button" className="btn" onClick={() => world.retryRocket()}>Fly it again</button></p></>
      ) : (
        <><p><b>That was fast. {speed} m/s fast.</b> Rockets blow up a lot before they work.</p><p className="links"><button type="button" className="btn main" autoFocus onClick={() => world.retryRocket()}>Try again</button><button type="button" className="btn" onClick={() => world.leaveRocket()}>Leave it</button></p></>
      )}
    </div>
  );
}

/** A stick on the left and two buttons on the right, for thumbs. */
function Pad({ world }: { world: World }) {
  const { action, driving } = useUi();
  const [knob, setKnob] = useState<[number, number]>([0, 0]);
  const base = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    setKnob([x, y]);
    world.joystick(l < 0.16 ? 0 : x, l < 0.16 ? 0 : -y);
  };
  const end = () => { setKnob([0, 0]); world.joystick(0, 0); };
  useEffect(() => () => world.joystick(0, 0), [world]);
  return (
    <div className="pad">
      <div ref={base} className="stick" aria-hidden="true" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch') move(e); }} onPointerUp={end} onPointerCancel={end}><i style={{ transform: `translate(${knob[0] * 34}px, ${knob[1] * 34}px)` }} /></div>
      <div className="thumbs">
        {driving ? <button type="button" className="btn" onPointerDown={() => world.honk()}>Honk</button> : <button type="button" className="btn" onPointerDown={() => world.jump()}>Jump</button>}
        <button type="button" className="btn main" disabled={!action} onClick={() => world.act()}>{driving ? 'Get out' : 'Do it'}</button>
      </div>
    </div>
  );
}

/** A second of start-up theatre while the planet is redrawn. */
function Boot({ look }: { look: Look }) {
  return (
    <div className="boot" data-boot={look} role="status">
      {look === 'linux' && <pre>{'[  OK  ] Mounted /planet\n[  OK  ] Started letters.service\n[  OK  ] Reached target Side Quests\n\nmanish@planet:~$ '}<i>_</i></pre>}
      {look === 'mac' && <div className="hello"><span className="compact" aria-hidden="true"><i /></span><p>Welcome back.</p></div>}
      {look === 'windows' && <div className="hello"><span className="panes" aria-hidden="true"><i /><i /><i /><i /></span><p>Starting Manish 95</p><span className="load"><i /></span></div>}
    </div>
  );
}
