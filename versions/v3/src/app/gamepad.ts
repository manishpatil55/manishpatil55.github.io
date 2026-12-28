import type { World } from '@/game/engine';
import { ui } from '@/game/store';
import { closePanel } from './Panels';

/** Where the standard mapping puts everything. */
const A = 0, B = 1, X = 2, Y = 3, RT = 7, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
type Way = 'up' | 'down' | 'left' | 'right';
const KEYS: Record<Way, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };

// ---------------------------------------------------------------- things you can feel

export type Buzz = 'land' | 'pick' | 'hit' | 'crash' | 'win';
/** For phones, on and off times in ms. For a pad, the heavy motor, the light motor and how long. */
const FEELS: Record<Buzz, { phone: number[]; pad: [heavy: number, light: number, ms: number] }> = {
  land: { phone: [10], pad: [0.16, 0.1, 70] },
  pick: { phone: [14], pad: [0, 0.3, 60] },
  hit: { phone: [26], pad: [0.4, 0.25, 120] },
  crash: { phone: [90, 40, 140], pad: [0.85, 0.6, 420] },
  win: { phone: [24, 60, 24, 60, 50], pad: [0.22, 0.5, 260] },
};
const ORDER: Buzz[] = ['land', 'pick', 'hit', 'crash', 'win'];
let held: Gamepad | null = null;
let last = { at: -1e9, rank: 0, ms: 0 };

/** A short buzz in the hands, on phones and gamepads that can. Never when less motion was asked for. */
export function buzz(kind: Buzz) {
  if (typeof navigator === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const feel = FEELS[kind], now = performance.now(), rank = ORDER.indexOf(kind);
  // a small bump never cuts a bigger one short
  if (now < last.at + last.ms && rank <= last.rank) return;
  last = { at: now, rank, ms: Math.max(feel.pad[2], 60) };
  // browsers refuse, and complain, until the page has been touched
  if (ui.get().touch && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(feel.phone);
  const [strongMagnitude, weakMagnitude, duration] = feel.pad;
  if (held?.connected) held.vibrationActuator?.playEffect?.('dual-rumble', { startDelay: 0, duration, strongMagnitude, weakMagnitude })?.catch(() => undefined);
}

// ---------------------------------------------------------------- sticks

/** A round dead zone, then an even ramp to 1 at the rim. */
export function stick(x = 0, y = 0, dead = 0.2): [number, number] {
  const l = Math.hypot(x, y);
  if (!(l > dead)) return [0, 0];
  const k = Math.min(1, (l - dead) / (0.94 - dead)) / l;
  return [x * k, y * k];
}

// ---------------------------------------------------------------- moving around in windows

const CAN = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)';
/** The window the D-pad works in: whatever is in front. */
const front = () => document.querySelector<HTMLElement>('.win[aria-modal="true"]') ?? document.querySelector<HTMLElement>('.booster') ?? document.querySelector<HTMLElement>('.win.card') ?? document.querySelector<HTMLElement>('.title');
const inside = (box: HTMLElement) => [...box.querySelectorAll<HTMLElement>(CAN)].filter((e) => e.getClientRects().length > 0);

function focus(e: HTMLElement) {
  e.focus({ focusVisible: true } as FocusOptions);
  // some browsers only show the ring for keyboards
  if (!e.matches(':focus-visible')) {
    const before = e.style.outline;
    e.style.outline = '3px solid #39c7d9';
    e.addEventListener('blur', () => { e.style.outline = before; }, { once: true });
  }
}

/** To the closest control in that direction. With none left, the window scrolls. */
function walk(box: HTMLElement, way: Way) {
  const all = inside(box), now = document.activeElement as HTMLElement | null;
  if (!now || !all.includes(now)) { const first = box.querySelector<HTMLElement>('.btn.main:not(:disabled)') ?? all.find((e) => !e.matches('.shut')) ?? all[0]; if (first) focus(first); else scroll(box, way === 'up' ? -90 : 90); return; }
  const a = now.getBoundingClientRect(), side = way === 'left' || way === 'right', sign = way === 'up' || way === 'left' ? -1 : 1;
  let best: HTMLElement | null = null, least = Infinity;
  for (const e of all) {
    if (e === now) continue;
    const b = e.getBoundingClientRect();
    const ahead = sign * (side ? (b.left + b.right - a.left - a.right) / 2 : (b.top + b.bottom - a.top - a.bottom) / 2);
    // sideways means the same row; up and down may drift
    const off = side ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
    if (ahead < 3 || (side && off > 0)) continue;
    const far = ahead + off * 0.6 + (side ? 0 : Math.abs(b.left - a.left) * 0.02);
    if (far < least) { least = far; best = e; }
  }
  if (best) focus(best); else if (!side) scroll(box, sign * 90);
}
function scroll(box: HTMLElement, by: number) {
  const el = [box.querySelector<HTMLElement>('.pane'), box].find((e) => e && e.scrollHeight > e.clientHeight + 1);
  el?.scrollBy({ top: by });
}

/**
 * Play with a gamepad. Left stick runs, right stick looks, A jumps (and burns in the booster),
 * X or the right trigger does what the button on screen says, B closes, Start opens the quests,
 * Y honks. In windows the D-pad or left stick moves and A presses. Returns the clean-up.
 *
 * It also passes the world's thuds on to phones and pads, which is why it runs without a pad too.
 */
export function gamepad(world: World): () => void {
  let raf = 0, before = 0, index = -1, burning = false, ran = false, away = false, gone = false;
  let was: boolean[] = [];
  let way: Way | null = null, again = 0;

  const release = () => {
    if (ran) world.joystick(0, 0);
    if (burning) world.key('Thrust', false);
    ran = burning = false;
    way = null;
  };

  /** The pad in use: the last one somebody pressed a button on. */
  const pick = (): Gamepad | null => {
    const pads = [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p?.connected);
    const now = pads.find((p) => p.index === index);
    const other = pads.find((p) => p.index !== index && p.buttons.some((b) => b.pressed));
    if (now && !other) return now;
    const next = other ?? pads[0] ?? null;
    if (index >= 0) release();
    index = next?.index ?? -1;
    // whatever is already held does not count as a press, except on the pad that just asked for our attention
    was = next && !other ? next.buttons.map((b) => b.pressed) : [];
    return next;
  };

  const tick = (now: number) => {
    raf = 0;
    if (gone) return;
    const pad = held = pick();
    if (!pad) { before = 0; return; }
    raf = requestAnimationFrame(tick);
    const dt = before ? Math.min(0.05, (now - before) / 1000) : 0;
    before = now;
    const down = pad.buttons.map((b) => b.pressed || b.value > 0.5);
    // another window is in front: let go of everything, and ignore what is held when we come back
    if (!document.hasFocus()) { if (!away) release(); away = true; return; }
    if (away) { away = false; was = down; return; }
    const hit = (b: number) => !!down[b] && !was[b];

    const u = ui.get(), falling = u.rocket?.state === 'fall';
    const box = u.phase === 'loading' ? null : front();
    const modal = !!u.panel || u.phase === 'title' || (!!u.rocket && !falling);
    const [lx, ly] = stick(pad.axes[0], pad.axes[1]);

    // run
    if (u.phase === 'play' && !modal && !falling) {
      // in a card the D-pad reads the card, otherwise it runs too
      const px = u.card ? 0 : +!!down[RIGHT] - +!!down[LEFT], py = u.card ? 0 : +!!down[UP] - +!!down[DOWN];
      const x = lx || px, y = -ly || py;
      if (x || y || ran) world.joystick(x, y);
      ran = !!(x || y);
      const [rx, ry] = stick(pad.axes[2], pad.axes[3], 0.16);
      // gentle near the middle, quick at the rim; look() expects pixels of dragging
      if (rx || ry) { const l = Math.hypot(rx, ry); world.look(rx * l * 520 * dt, ry * l * 300 * dt); }
    } else if (ran) { world.joystick(0, 0); ran = false; }

    // burn: held from a press made during the fall
    if (falling && !burning && (hit(A) || hit(X) || hit(RT))) { burning = true; world.key('Thrust', true); }
    if (burning && (!falling || !(down[A] || down[X] || down[RT]))) { burning = false; world.key('Thrust', false); }

    // move around in whatever is open
    if (box && !falling && (modal || u.card)) {
      let to: Way | null = down[UP] ? 'up' : down[DOWN] ? 'down' : down[LEFT] ? 'left' : down[RIGHT] ? 'right' : null;
      if (!to && modal && Math.hypot(lx, ly) > 0.55) to = Math.abs(lx) > Math.abs(ly) ? (lx > 0 ? 'right' : 'left') : ly > 0 ? 'down' : 'up';
      const snake = u.panel === 'snake';
      if (to && (to !== way || (!snake && now > again))) {
        again = now + (to === way ? 130 : 420);
        if (snake) for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { code: KEYS[to], key: KEYS[to] }));
        else walk(box, to);
      }
      way = to;
      const [, ry] = stick(pad.axes[2], pad.axes[3]);
      if (modal && ry) scroll(box, ry * 900 * dt);
    } else way = null;

    if (!falling && !burning) {
      if (hit(A)) {
        const el = document.activeElement as HTMLElement | null;
        // in a card, A only presses what the D-pad chose; otherwise it still jumps
        const chosen = box && el && el !== box && box.contains(el) && el.matches(CAN) && (modal || el.matches(':focus-visible') || !!el.style.outline) ? el : null;
        if (chosen) chosen.click();
        else if (u.phase === 'title') box?.querySelector<HTMLElement>('.btn.main:not(:disabled)')?.click();
        else if (modal) { if (box && u.panel !== 'snake') walk(box, 'down'); } else if (u.phase === 'play') world.jump();
      } else if (hit(X) || hit(RT)) { if (!modal && u.phase === 'play') world.act(); }
    }
    if (u.phase === 'play') {
      if (hit(B)) { if (u.panel) closePanel(); else if (u.card) ui.set({ card: null }); else if (u.rocket) world.leaveRocket(); }
      if (hit(START) && !u.rocket) { if (u.panel) closePanel(); else ui.set({ panel: 'log', card: null }); }
      if (hit(Y) && !u.panel && !u.rocket) world.honk();
    } else if (u.phase === 'title' && hit(START)) box?.querySelector<HTMLElement>('.btn.main:not(:disabled)')?.click();
    was = down;
  };

  const wake = () => { if (!raf && !gone) { before = 0; raf = requestAnimationFrame(tick); } };
  const left = () => { if (!pick()) { release(); held = null; } };
  const hide = () => { release(); away = true; };
  const unseen = () => { if (document.hidden) hide(); };
  addEventListener('gamepadconnected', wake);
  addEventListener('gamepaddisconnected', left);
  addEventListener('blur', hide);
  document.addEventListener('visibilitychange', unseen);
  if ([...(navigator.getGamepads?.() ?? [])].some((p) => p?.connected)) wake();

  // the world already announces its thuds as noises, so listen in on those
  const band = world.band, fx = band.fx;
  band.fx = (kind, v) => {
    fx.call(band, kind, v);
    if (kind === 'boom') buzz('crash');
    else if (kind === 'win' || kind === 'land' || kind === 'pick') buzz(kind);
    // the learning cars crash quietly in the distance; only what happens to you is felt
    else if (kind === 'hit' && (v ?? 1) > 0.5) buzz('hit');
  };

  return () => {
    gone = true;
    cancelAnimationFrame(raf);
    release();
    held = null;
    band.fx = fx;
    removeEventListener('gamepadconnected', wake);
    removeEventListener('gamepaddisconnected', left);
    removeEventListener('blur', hide);
    document.removeEventListener('visibilitychange', unseen);
  };
}
