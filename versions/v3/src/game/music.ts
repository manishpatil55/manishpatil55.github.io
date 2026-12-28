/**
 * What Manish is playing on Spotify right now, through Spindle, his own widget
 * (https://github.com/manishpatil55/spindle).
 *
 * With `?format=json` the widget answers in words: title, artist, cover and the colours it took from that cover.
 * This always asks for words first. Only when they don't come does it fall back to the picture the widget draws.
 */
const WIDGET = 'https://spindle-widgets.vercel.app/api/spotify';
export type Colors = { body: string; ink: string; soft: string; accent: string };
export type Track = {
  live: boolean; title: string; artist: string; album?: string; art?: string; url?: string;
  /** Milliseconds, and `at` is when they were true. */
  progress?: number; duration?: number; at: number;
  /** When it was last played, in milliseconds. */
  playedAt?: number;
  colors?: Colors;
};
export type Music = { kind: 'wait' } | { kind: 'track'; track: Track } | { kind: 'picture'; src: string } | { kind: 'off' };

const text = (v: unknown, most = 160) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, most) : undefined);
const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
const link = (v: unknown, ok: RegExp) => { const t = text(v, 400); return t && ok.test(t) ? t : undefined; };

// ---------------------------------------------------------------- colours

type Rgb = [number, number, number];
const rgb = (v: unknown): Rgb | null => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) as Rgb : null);
const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const light = (c: Rgb) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: Rgb, b: Rgb) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** Moves a colour toward black or white, only as far as it takes to be readable on `back`. */
function readable(c: Rgb, back: Rgb, need: number): Rgb {
  const goal: Rgb = light(back) < 0.18 ? [255, 255, 255] : [0, 0, 0];
  for (let k = 0; k < 1; k += 0.05) {
    const next = c.map((v, i) => v + (goal[i] - v) * k) as Rgb;
    if (contrast(next, back) >= need) return next;
  }
  return goal;
}
function colours(v: unknown): Colors | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const body = rgb(o.body), ink = rgb(o.ink), soft = rgb(o.soft), accent = rgb(o.accent);
  if (!body || !ink || !soft || !accent) return undefined;
  return { body: hex(body), ink: hex(readable(ink, body, 8)), soft: hex(readable(soft, body, 4.8)), accent: hex(readable(accent, body, 4.5)) };
}

// ---------------------------------------------------------------- asking

/** The song; 'off' when the widget answers but has no song to give (its picture would only say the same); null when it can't talk. */
async function words(signal: AbortSignal): Promise<Music | null> {
  const r = await fetch(`${WIDGET}?format=json`, { credentials: 'omit', signal });
  if (!r.headers.get('content-type')?.includes('json')) return null;
  const d = (await r.json()) as Record<string, unknown> | null;
  const title = text(d?.title), artist = text(d?.artist);
  if (!r.ok || !d || !title || !artist) return { kind: 'off' };
  const live = d.is_playing === true, duration = number(d.duration_ms) || undefined, progress = number(d.progress_ms), played = number(d.played_at);
  return {
    kind: 'track',
    track: {
      live, title, artist, album: text(d.album), duration, progress: progress === undefined ? undefined : Math.min(progress, duration ?? progress), at: Date.now(),
      art: link(d.art, /^https:\/\/([\w-]+\.)*(scdn\.co|spotifycdn\.com)\/[\w/.-]+$/), url: link(d.url, /^https:\/\/open\.spotify\.com\//),
      playedAt: !live && played ? played * 1000 : undefined, colors: colours(d.colors),
    },
  };
}
const drawing = () => new Promise<Music>((done) => {
  const src = `${WIDGET}?background_color=14122b&border_color=14122b&t=${Math.floor(Date.now() / 60000)}`;
  const i = new Image();
  i.onload = () => done(i.naturalWidth ? { kind: 'picture', src } : { kind: 'off' });
  i.onerror = () => done({ kind: 'off' });
  i.src = src;
});

/** True when nothing a visitor could see has changed. A song that simply played on counts as the same. */
function same(a: Music, b: Music) {
  if (a.kind === 'picture' && b.kind === 'picture') return a.src === b.src;
  if (a.kind !== 'track' || b.kind !== 'track') return a.kind === b.kind;
  const p = a.track, q = b.track;
  if (p.live !== q.live || p.title !== q.title || p.artist !== q.artist || p.album !== q.album || p.art !== q.art || p.url !== q.url || p.duration !== q.duration || p.playedAt !== q.playedAt || p.colors?.body !== q.colors?.body) return false;
  if (!q.live) return true;
  if (p.progress === undefined || q.progress === undefined) return p.progress === q.progress;
  return Math.abs(p.progress + q.at - p.at - q.progress) < 2500;
}

const LIVE = 20_000, QUIET = 60_000, RETRY = 30_000;

export function listen(tell: (m: Music) => void) {
  let timer = 0, stop = false, busy = false, asked = 0, missed = 0;
  let known: Music = { kind: 'wait' };
  let call: AbortController | null = null;
  const ask = async () => {
    clearTimeout(timer);
    if (stop || busy || document.hidden) return;
    busy = true;
    asked = Date.now();
    call = new AbortController();
    const late = window.setTimeout(() => call?.abort(), 14_000);
    let next = await words(call.signal).catch(() => null);
    clearTimeout(late);
    if (next?.kind === 'track') missed = 0;
    // one lost answer is no reason to take a song down
    else if (++missed === 1 && known.kind === 'track') next = known;
    else if (!next && !stop) next = await drawing();
    busy = false;
    if (stop || !next) return;
    if (!same(known, next)) { known = next; tell(next); }
    timer = window.setTimeout(ask, missed ? Math.min(RETRY * missed, 180_000) : next.kind === 'track' && next.track.live ? LIVE : QUIET);
  };
  const back = () => { if (document.hidden) clearTimeout(timer); else if (Date.now() - asked > 8000) ask(); else { clearTimeout(timer); timer = window.setTimeout(ask, 8000); } };
  document.addEventListener('visibilitychange', back);
  ask();
  return () => { stop = true; clearTimeout(timer); call?.abort(); document.removeEventListener('visibilitychange', back); };
}
