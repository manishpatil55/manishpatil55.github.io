'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { EMAIL } from '@/content';
import type { World } from '@/game/engine';
import { PAGES } from '@/game/quests';
import { SIZE_NAMES } from '@/game/screen';
import { ui } from '@/game/store';
import { closePanel } from './Panels';
import { useUi } from './useUi';

/** Panels that only load once the planet has. */

export function Letters({ world }: { world: World }) {
  const { size, touch } = useUi();
  return (
    <div className="sizes">
      <p id="letters">Letter size{!touch && <>, or press <kbd>-</kbd> and <kbd>=</kbd></>}</p>
      <div className="pick" role="group" aria-labelledby="letters">{SIZE_NAMES.map((n, i) => <button key={n} type="button" className="btn" aria-pressed={i === size} onClick={() => world.resizeLetters(i - size)}>{n[0].toUpperCase() + n.slice(1)}</button>)}</div>
    </div>
  );
}

// -------------------------------------------------------------------- the telescope

export function Stars({ world }: { world: World }) {
  const [name, setName] = useState(() => world.starName ?? '');
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => { if (!ui.get().touch) field.current?.focus({ preventScroll: true }); }, []);
  const ok = name.trim();
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!ok) return; world.nameStars(ok); closePanel(); }}>
      <label htmlFor={id}>Whose name goes up there?</label>
      <input ref={field} id={id} className="field big" value={name} maxLength={14} autoComplete="off" spellCheck={false} placeholder="Your name" onChange={(e) => setName(e.target.value)} />
      <p className="faint">Up to 14 letters, one star for every dot. It stays in this browser and shines above the telescope until you change it.</p>
      <p className="links"><button type="submit" className="btn main" disabled={!ok}>Write it in the sky</button></p>
    </form>
  );
}

// -------------------------------------------------------------------- the parrot at the tea stall

/** The place in what she said where she was least sure of the next letter. */
function spot(bird: World['bird'], said: string) {
  let best = Math.min(said.length, Math.max(1, said.length >> 1)), least = 2;
  for (let i = Math.min(8, said.length >> 1); i < said.length; i++) {
    const top = bird.odds(said.slice(0, i))[0]?.chance ?? 1;
    if (/[a-z]/i.test(said[i - 1]) && top < least) { least = top; best = i; }
  }
  return best;
}
const BAR = 16;
const show = (c: string) => (c === ' ' ? 'space' : c);

export function ParrotPanel({ world }: { world: World }) {
  const bird = world.bird;
  const [, again] = useState(0);
  const [note, setNote] = useState('');
  const [said, setSaid] = useState(() => { const text = bird.say(); return { text, at: spot(bird, text) }; });
  const talk = () => { const text = bird.say(); setSaid({ text, at: spot(bird, text) }); world.props.polly.talk = 1.6; for (let i = 0; i < 5; i++) window.setTimeout(() => world.band.fx('talk'), i * 70); };
  const page = PAGES[bird.meals];
  const feed = () => { const name = world.feedParrot(); if (!name) return; setNote(`She read ${name}.`); again((n) => n + 1); talk(); };
  const before = said.text.slice(0, said.at);
  const odds = bird.odds(before).slice(0, 5);
  return (
    <>
      <p className="speech polly" aria-live="polite">{said.text || '...'}</p>
      <p className="links">
        {page ? <button type="button" className="btn main" onClick={feed}>Feed her {page.name}</button> : <button type="button" className="btn main" onClick={talk}>Make her talk again</button>}
        {page && <button type="button" className="btn" onClick={talk}>Make her say something else</button>}
      </p>
      <p role="status">{bird.meals === 0 ? 'She has read nothing yet, so every letter seems as likely as any other.' : `${note || 'She remembers what she read.'} ${bird.letters.toLocaleString('en')} letters so far, and she looks ${bird.reach} ${bird.reach === 1 ? 'letter' : 'letters'} back before each guess.${page ? '' : ' That was everything there is to read here.'}`}</p>
      <div>
        <h3>After “{before.slice(-14).trimStart()}”, she would write</h3>
        <ul className="odds">{odds.map((o) => <li key={o.letter}><b>{show(o.letter)}</b><span aria-hidden="true">[{'#'.repeat(Math.max(1, Math.round(o.chance * BAR))).padEnd(BAR, '.')}]</span><span>{Math.round(o.chance * 100)}%</span></li>)}</ul>
      </div>
      <p className="faint">She guesses the next letter from the last few, again and again. That is all a language model does. Hers is only much smaller.</p>
    </>
  );
}

// -------------------------------------------------------------------- the lake

const HULL = [24, 22, 20], LONGEST = 60;
/** Breaks a message into lines that fit the hull, which gets narrower lower down. */
function onHull(text: string) {
  const rows = ['', '', ''];
  let r = 0;
  for (let word of text.replace(/\s+/g, ' ').trim().split(' ')) {
    while (word && r < 3) {
      const room = HULL[r] - rows[r].length - (rows[r] ? 1 : 0);
      if (word.length <= room) { rows[r] += (rows[r] ? ' ' : '') + word; word = ''; } else if (word.length > HULL[Math.min(r + 1, 2)] && room > 3) { rows[r] += (rows[r] ? ' ' : '') + word.slice(0, room); word = word.slice(room); r++; } else r++;
    }
  }
  return rows.map((t, i) => { const left = Math.floor((HULL[i] - t.length) / 2); return ' '.repeat(left) + t + ' '.repeat(HULL[i] - t.length - left); });
}

export function Boat({ world }: { world: World }) {
  const [text, setText] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => { if (!ui.get().touch) field.current?.focus({ preventScroll: true }); }, []);
  const [a, b, c] = useMemo(() => onHull(text), [text]);
  const picture = [
    '              /\\              ',
    '             /  \\             ',
    '            /    \\            ',
    ' __________/______\\__________ ',
    ` \\ ${a} / `, `  \\ ${b} /  `, `   \\ ${c} /   `,
    '    \\____________________/    ',
    '~ ~~~ ~~ ~~~~ ~~ ~~~ ~~~~ ~ ~~',
  ].join('\n');
  const ok = text.trim();
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!ok) return; world.floatBoat(); closePanel(); }}>
      <pre className="boat" aria-hidden="true">{picture}</pre>
      <label htmlFor={id}>What should it say?</label>
      <input ref={field} id={id} className="field" value={text} maxLength={LONGEST} autoComplete="off" placeholder="A wish, a joke, a hello" onChange={(e) => setText(e.target.value)} />
      <p className="faint">Nothing is sent anywhere. The boat only sails on this planet, on this screen.</p>
      <p className="links">
        <button type="submit" className="btn main" disabled={!ok}>Float it</button>
        {ok && <a className="btn" href={`mailto:${EMAIL}?subject=${encodeURIComponent('A paper boat from your planet')}&body=${encodeURIComponent(ok)}`}>Email it to me as well</a>}
      </p>
    </form>
  );
}
