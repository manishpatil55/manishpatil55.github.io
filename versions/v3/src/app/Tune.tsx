'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { QUESTS } from '@/game/quests';
import type { Track } from '@/game/music';
import { ui } from '@/game/store';
import './tune.css';
import { useUi } from './useUi';

const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const ago = (ms: number) => {
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  const say = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'} ago`;
  return m < 2 ? 'Just now' : m < 60 ? say(m, 'minute') : h < 24 ? say(h, 'hour') : d < 60 ? say(d, 'day') : say(Math.floor(d / 30), 'month');
};

/** The time, kept fresh only as often as something on screen needs it. */
function useNow(every: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { setNow(Date.now()); const t = window.setInterval(() => setNow(Date.now()), every); return () => clearInterval(t); }, [every]);
  return now;
}

const PLANET = '   .-""-.\n .\' ~  , \'.\n/ .    ~   \\\n\\   ~   .  /\n \'. ,   ~.\'\n   \'-..-\'';
const RECORD = '   .-""-.\n .\' .--. \'.\n/  /    \\  \\\n\\  \\    /  /\n \'. \'--\' .\'\n   \'-..-\'';

/** A cover that is missing, or will not load, gives way to a drawing in letters. */
function Cover({ src }: { src?: string }) {
  const [lost, setLost] = useState<string>();
  return src && src !== lost
    ? <img className="tune-art" src={src} alt="" width={300} height={300} draggable={false} onError={() => setLost(src)} />
    : <span className="tune-art tune-drawn" aria-hidden="true">{RECORD}</span>;
}

const Mark = () => (
  <span className="tune-mark">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" /></svg>
    Spotify
  </span>
);

/** `[~~~~~~o-----]` as wide as there is room for, where the planet is made of letters; a plain bar on the other two computers. */
function Line({ at, done = '~', head = 'o', rest = '-' }: { at: number; done?: string; head?: string; rest?: string }) {
  return (
    <span className="tune-line" style={{ '--at': at, '--ends': head ? '3ch' : '2ch' } as CSSProperties} aria-hidden="true">
      <span className="tune-ascii">[<b>{done.repeat(80)}</b>{head && <b className="tune-head">{head}</b>}<span>{rest.repeat(80)}</span>]</span>
      <span className="tune-bar"><i /></span>
    </span>
  );
}

function Song({ track }: { track: Track }) {
  const timed = track.live && track.progress !== undefined && !!track.duration;
  const now = useNow(timed ? 1000 : 30_000);
  const at = timed ? Math.min(track.duration!, track.progress! + Math.max(0, now - track.at)) : 0;
  return (
    <>
      <Cover src={track.art} />
      <span className="tune-words">
        <span className="tune-title">{track.title}</span>
        <span className="tune-artist">{track.artist}</span>
        {track.album && <span className="tune-album">{track.album}</span>}
        {timed ? (
          <span className="tune-foot"><Line at={at / track.duration!} /><span className="tune-time">{clock(at)}<span className="tune-total"> / {clock(track.duration!)}</span></span></span>
        ) : track.playedAt ? <span className="tune-foot tune-when">{ago(now - track.playedAt)}</span> : null}
      </span>
    </>
  );
}

function BandBox({ found }: { found: number }) {
  const all = QUESTS.length;
  return (
    <>
      <span className="tune-art tune-drawn" aria-hidden="true">{PLANET}</span>
      <span className="tune-words">
        <span className="tune-title">Side Quests</span>
        <span className="tune-artist">{found ? `A guitar and ${found} more` : 'One lonely guitar'}</span>
        <span className="tune-album">{found === all ? 'The whole band is here' : 'Each quest adds an instrument'}</span>
        <span className="tune-foot"><Line at={found / all} done="#" head="" rest="." /><span className="tune-time">{found}<span className="tune-total"> / {all}</span></span></span>
      </span>
    </>
  );
}

/** The music box: the song on my Spotify when there is a signal, the planet's own band when there isn't. */
export function Tune({ size = 'corner' }: { size?: 'corner' | 'large' }) {
  const { music, done, look } = useUi();
  const track = music.kind === 'track' ? music.track : null;
  const picture = music.kind === 'picture' ? music.src : null;
  const label = track ? (track.live ? 'Listening now' : 'Last played') : picture ? 'On my Spotify' : 'The planet’s band';
  const c = look === 'linux' ? track?.colors : undefined;
  const style = c && ({ '--t-back': c.body, '--t-ink': c.ink, '--t-soft': c.soft, '--t-line': c.accent } as CSSProperties);
  const inside = (
    <span className="tune-frame">
      <span className="tune-top"><span className="tune-label">{label}</span>{track || picture ? <Mark /> : null}</span>
      {track ? <Song track={track} /> : picture ? <img className="tune-picture" src={picture} alt="" /> : <BandBox found={done.length} />}
    </span>
  );
  const props = { className: 'tune', 'data-size': size, 'data-live': track?.live || undefined, style };
  if (size === 'large') return <div {...props}>{inside}</div>;
  const reads = track ? `${label}: ${track.title} by ${track.artist}, on Spotify.` : picture ? 'What I am listening to on Spotify.' : `The planet’s band, ${done.length + 1} ${done.length ? 'instruments' : 'instrument'}.`;
  return <button type="button" {...props} aria-label={`${reads} Open the radio`} onClick={() => ui.set({ panel: 'radio', card: null })}>{inside}</button>;
}
