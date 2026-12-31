'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { EMAIL } from '@/content';
import type { World } from '@/game/engine';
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
