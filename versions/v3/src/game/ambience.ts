/**
 * How the place around the player should sound, every number from 0 to 1. World fills it in;
 * nothing has to be smoothed, the fades happen here. `nearness()` turns metres into 0 to 1.
 */
export type Air = {
  /** How fast you move: vel / 8.6 on foot, |carSpeed| / 20 in the rickshaw, 0 while a window is open. */
  speed: number;
  /** How high you are: alt / 6 in a jump, height / 80 in the booster. */
  height: number;
  /** The closest pond: nearness(metres to its edge, 2, 22). Standing in it is 1. */
  water: number;
  /** 0 in daylight, 1 on the dark side: smoothstep(-0.15, 0.25, -up.dot(planet.sun)). */
  night: number;
  /** nearness(metres to the market, 7, 30). */
  market: number;
  /** nearness(metres to the arcade, 4, 18). */
  arcade: number;
  /** nearness(metres to the track, 10, 38), times 0.35 while the cars are parked. */
  crowd: number;
  /** nearness(metres to the track, 8, 34) while the cars run, otherwise 0. */
  tyres: number;
  /** Turns all of it down together: 0 when playing, about 0.6 in a window, 0.4 on the title screen. */
  hush: number;
};

/** 1 within `full` metres, fading evenly to 0 at `none`. */
export const nearness = (metres: number, full: number, none: number) => { const k = Math.min(1, Math.max(0, (none - metres) / (none - full))); return k * k * (3 - 2 * k); };

type Voice = 'wind' | 'water' | 'crickets' | 'birds' | 'market' | 'arcade' | 'crowd' | 'tyres';
/** How loud each voice gets when its number is 1. The band's quietest part peaks at 0.13. */
const LOUD: Record<Voice, number> = { wind: 0.05, water: 0.05, crickets: 0.017, birds: 0.028, market: 0.05, arcade: 0.028, crowd: 0.04, tyres: 0.036 };
/** Low enough to keep the loops small, high enough for a cricket. */
const RATE = 22050;

/**
 * The soft sound of the place, under the music. Every voice is a loop worked out in code the first
 * time it is needed, a few milliseconds a frame so nothing stutters, then left running: one source
 * and one gain each, and no new nodes per frame.
 * The loops all have different lengths, so together they do not repeat.
 */
export class Ambience {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private voices = new Map<Voice, { source: AudioBufferSourceNode; gain: GainNode; level: number }>();
  private making: { name: Voice; work: Work<Loop> } | null = null;
  private wait = 0;
  private level = -1;
  private blow = -1;
  private audio: () => { ctx: AudioContext; out: GainNode } | null;

  /** `audio` gives the band's context and the node to play into, or null while the sound is off. */
  constructor(audio: () => { ctx: AudioContext; out: GainNode } | null) { this.audio = audio; }

  update(dt: number, air: Air) {
    if (this.making && this.ctx) this.make();
    // eight times a second is plenty, the gains glide in between
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.125;
    const a = this.audio();
    if (!a) { this.master(0); return; }
    if (a.ctx !== this.ctx) this.open(a.ctx, a.out);
    this.master(1 - 0.85 * unit(air.hush));

    const night = unit(air.night), high = unit(air.height), low = 1 - high;
    const wind = Math.min(1, 0.14 + unit(air.speed) * 0.5 + high * 0.8);
    const want: Record<Voice, number> = {
      wind,
      water: unit(air.water) * low,
      crickets: night * night * low,
      birds: (1 - night) ** 2 * (0.6 + 0.4 * low) * (1 - 0.6 * unit(air.crowd)),
      market: unit(air.market) * low,
      arcade: unit(air.arcade) * low,
      crowd: unit(air.crowd) * low,
      tyres: unit(air.tyres) * low,
    };
    for (const name of Object.keys(want) as Voice[]) {
      const level = want[name];
      const v = this.voices.get(name);
      if (!v) { if (level > 0.02 && !this.making) this.making = { name, work: LOOPS[name]() }; continue; }
      if (Math.abs(level - v.level) < 0.015 && !(level === 0 && v.level > 0)) continue;
      v.level = level;
      v.gain.gain.setTargetAtTime(level * LOUD[name], this.ctx!.currentTime, 0.45);
    }
    if (this.filter && Math.abs(wind - this.blow) > 0.03) { this.blow = wind; this.filter.frequency.setTargetAtTime(240 + wind * 620, this.ctx!.currentTime, 0.5); }
  }

  dispose() {
    this.voices.forEach(({ source, gain }) => { try { source.stop(); } catch { /* it never started */ } source.disconnect(); gain.disconnect(); });
    this.voices.clear();
    this.filter?.disconnect();
    this.bus?.disconnect();
    this.ctx = this.bus = this.filter = this.making = null;
    this.level = this.blow = -1;
    this.wait = 0;
  }

  private open(ctx: AudioContext, out: GainNode) {
    this.dispose();
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(out);
  }
  private master(level: number) {
    if (!this.bus || !this.ctx || Math.abs(level - this.level) < 0.02) return;
    this.level = level;
    this.bus.gain.setTargetAtTime(level, this.ctx.currentTime, level ? 0.6 : 0.12);
  }
  /** A few milliseconds of work on the loop in progress. */
  private make() {
    const { name, work } = this.making!, until = performance.now() + 3;
    for (;;) {
      const step = work.next();
      if (step.done) { this.making = null; this.start(name, step.value); return; }
      if (performance.now() > until) return;
    }
  }
  private start(name: Voice, loop: Loop) {
    const c = this.ctx!, source = c.createBufferSource(), gain = c.createGain();
    const b = c.createBuffer(loop.length, loop[0].length, RATE);
    loop.forEach((d, i) => b.getChannelData(i).set(d));
    source.buffer = b;
    source.loop = true;
    gain.gain.value = 0;
    if (name === 'wind') {
      this.filter = c.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 320;
      source.connect(this.filter).connect(gain);
    } else source.connect(gain);
    gain.connect(this.bus!);
    source.start();
    this.voices.set(name, { source, gain, level: 0 });
  }
}

const unit = (v: number) => (v > 0 ? Math.min(1, v) : 0);

// ---------------------------------------------------------------- the loops, worked out sample by sample

type Loop = Float32Array[];
/** Work that can pause at every yield. */
type Work<T> = Generator<void, T, void>;
const TAU = Math.PI * 2;

/** The same "random" numbers every time, so it always sounds as it was tuned. */
function dice(seed: number) { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A resonance: how a pipe, a mouth or a puddle colours whatever goes in. */
function ring(f: number, width: number) {
  const r = Math.exp((-Math.PI * width) / RATE), a = 2 * r * Math.cos((TAU * f) / RATE), b = -r * r, k = 1 - r;
  let p = 0, q = 0;
  return (x: number) => { const y = k * x + a * p + b * q; q = p; p = y; return y; };
}
/** Something continuous, with its end faded into its beginning. */
function* endless(seconds: number, next: (i: number) => number): Work<Float32Array> {
  const n = Math.round(seconds * RATE), x = Math.round(RATE * 0.4), d = new Float32Array(n), long = new Float32Array(n + x);
  for (let i = 0; i < n + x; i++) { long[i] = next(i); if (i % 4096 === 0) yield; }
  for (let i = 0; i < n; i++) { const k = i / x; d[i] = k < 1 ? long[i] * Math.sin((k * Math.PI) / 2) + long[n + i] * Math.cos((k * Math.PI) / 2) : long[i]; }
  return d;
}
/** Adds one sound to a loop, running over the end into the start, a little to one side. */
function* put(loop: Loop, at: number, seconds: number, pan: number, wave: (t: number, k: number) => number): Work<void> {
  const n = loop[0].length, from = Math.round(at * RATE), len = Math.round(seconds * RATE);
  const l = Math.cos(((pan + 1) * Math.PI) / 4), r = Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < len; i++) { const v = wave(i / RATE, i / len), j = (from + i) % n; loop[0][j] += v * l; if (loop[1]) loop[1][j] += v * r; if ((i & 4095) === 4095) yield; }
  yield;
}
const pair = (seconds: number): Loop => [0, 1].map(() => new Float32Array(Math.round(seconds * RATE)));
/** Brings the loudest sample to 1, so LOUD means what it says. */
function even(loop: Loop): Loop {
  let top = 1e-6;
  for (const d of loop) for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i]));
  for (const d of loop) for (let i = 0; i < d.length; i++) d[i] /= top;
  return loop;
}

const LOOPS: Record<Voice, () => Work<Loop>> = {
  *wind() {
    const r = dice(1);
    // brown noise that comes in gusts; the gusts fit the loop a whole number of times
    let low = 0;
    return even([yield* endless(11, (i) => { low = low * 0.985 + (r() * 2 - 1) * 0.12; const t = (i / RATE / 11) * TAU; return low * (0.62 + 0.24 * Math.sin(t * 2) + 0.14 * Math.sin(t * 5 + 1)); })]);
  },
  *water() {
    const r = dice(2), a = ring(520, 260), b = ring(1150, 500);
    const bed = yield* endless(9.3, (i) => { const t = (i / RATE / 9.3) * TAU, n = r() * 2 - 1; return (a(n) * (0.6 + 0.4 * Math.sin(t * 4)) + b(n) * 0.5 * (0.5 + 0.5 * Math.sin(t * 7 + 2))) * 3; });
    const loop: Loop = [bed, bed.slice()];
    // small bubbles, each one rising as it goes
    for (let i = 0; i < 26; i++) { const f = 380 + r() * 700, v = 0.05 + r() * 0.1; yield* put(loop, r() * 9.3, 0.07, r() * 1.4 - 0.7, (t, k) => Math.sin(TAU * (f * t + f * 2.4 * t * t)) * v * Math.sin(Math.PI * k) ** 2); }
    return even(loop);
  },
  *crickets() {
    const loop = pair(7.1), r = dice(3);
    // three crickets, each with its own pitch, beat and place
    for (const [f, every, pan, v] of [[4150, 0.71, -0.7, 1], [4480, 0.8875, 0.5, 0.7], [3900, 1.42, 0.1, 0.45]]) {
      for (let at = 0.1 + r() * 0.3, i = 0; i < Math.round(7.1 / every); i++) {
        if (r() < 0.14) continue;
        for (let p = 0; p < 3; p++) yield* put(loop, at + i * every + p * 0.055, 0.042, pan, (t, k) => Math.sin(TAU * f * t) * v * Math.sin(Math.PI * k) ** 2);
      }
    }
    return even(loop);
  },
  *birds() {
    const loop = pair(16.7), r = dice(4);
    for (let song = 0; song < 7; song++) {
      const at = song * 2.35 + r() * 0.9, pan = r() * 1.6 - 0.8, base = 2100 + r() * 1300, v = 0.45 + r() * 0.55, kind = song % 3, notes = kind === 1 ? 6 : 2 + Math.floor(r() * 3);
      for (let i = 0; i < notes; i++) {
        const f = base * (kind === 1 ? 1 + (i % 2) * 0.12 : 1 - i * 0.07), bend = kind === 2 ? 1500 : kind === 0 ? -900 : 0, len = kind === 1 ? 0.06 : 0.13 + r() * 0.07;
        yield* put(loop, at + i * (kind === 1 ? 0.085 : 0.21), len, pan, (t, k) => Math.sin(TAU * (f * t + bend * t * t) + (kind === 0 ? 1.6 * Math.sin(TAU * 32 * t) : 0)) * v * Math.sin(Math.PI * k) ** 1.5);
      }
    }
    return even(loop);
  },
  *market() {
    const loop = pair(12.1), r = dice(5), VOWELS = [[700, 1150], [500, 1800], [320, 2200], [480, 900], [330, 800]];
    // seven people talking about nothing in particular
    for (let who = 0; who < 7; who++) {
      const pitch = 105 + r() * 130, pan = r() * 1.6 - 0.8, v = 0.35 + r() * 0.4;
      for (let at = r() * 1.5; at < 12.1; at += r() < 0.2 ? 0.7 + r() * 0.9 : 0.02) {
        const len = 0.11 + r() * 0.13, [f1, f2] = VOWELS[Math.floor(r() * VOWELS.length)], a = ring(f1, 90), b = ring(f2, 160), lift = pitch * (0.92 + r() * 0.22);
        let phase = 0;
        yield* put(loop, at, len, pan, (_, k) => { phase += (lift * (1 - k * 0.08)) / RATE; const buzz = (phase % 1) * 2 - 1 + (r() - 0.5) * 0.25; return (a(buzz) * 9 + b(buzz) * 5) * v * Math.sin(Math.PI * k) ** 0.8; });
        at += len;
      }
    }
    // and a chai glass now and then
    for (let i = 0; i < 5; i++) { const f = 2300 + r() * 900; yield* put(loop, 1 + i * 2.3 + r(), 0.22, r() - 0.5, (t, k) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2.74 * t)) * 0.55 * Math.exp(-t * 26) * (1 - k)); }
    return even(loop);
  },
  *arcade() {
    const loop = pair(8), r = dice(6);
    // the hum of the cabinet; 50 Hz fits the loop exactly
    yield* put(loop, 0, 8, 0, (t) => 0.6 * Math.sin(TAU * 100 * t) + 0.28 * Math.sin(TAU * 200 * t + 0.6) + 0.14 * Math.sin(TAU * 350 * t));
    // somebody else's game, two rooms away, on the band's own five notes
    const NOTES = [440, 495, 554.4, 659.3, 740, 880];
    for (let run = 0; run < 4; run++) for (let i = 0; i < 5; i++) { const f = NOTES[Math.floor(r() * NOTES.length)]; yield* put(loop, 0.4 + run * 1.95 + i * 0.11, 0.09, 0.3 - run * 0.2, (t, k) => (Math.sin(TAU * f * t) + Math.sin(TAU * f * 3 * t) / 3) * 0.24 * Math.sin(Math.PI * Math.min(1, k * 1.02)) ** 0.5); }
    return even(loop);
  },
  *crowd() {
    const r = dice(7), side = function* () { const a = ring(620, 300), b = ring(1080, 420); return yield* endless(10.3, (i) => { const t = (i / RATE / 10.3) * TAU, n = r() * 2 - 1; return (a(n) + b(n) * 0.7) * (0.6 + 0.22 * Math.sin(t * 3 + 1) + 0.18 * Math.max(0, Math.sin(t * 2)) ** 6); }); };
    return even([yield* side(), yield* side()]);
  },
  *tyres() {
    const loop = pair(6.1), r = dice(8);
    // small cars going by: a buzzing motor and a hiss of rubber, louder and higher coming, lower going
    for (let i = 0; i < 6; i++) {
      const f = 118 + r() * 60, dir = i % 2 ? 1 : -1, hiss = ring(1700 + r() * 500, 700);
      let phase = 0;
      for (const ear of [0, 1]) {
        phase = 0;
        yield* put([loop[ear]], i * 1.02, 1.9, -1, (_, k) => {
          phase += (f * (1.07 - 0.14 * k)) / RATE;
          const saw = (phase % 1) * 2 - 1, near = Math.sin(Math.PI * k) ** 3, pan = 0.5 + 0.38 * dir * (k * 2 - 1) * (ear ? 1 : -1);
          return (0.22 * Math.sin(TAU * phase) + 0.16 * saw * near + hiss(r() * 2 - 1) * 1.6) * near * pan;
        });
      }
    }
    return even(loop);
  },
};
