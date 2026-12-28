export type Instrument = 'kick' | 'claps' | 'bass' | 'hats' | 'marimba' | 'arp' | 'lead' | 'chords' | 'tabla' | 'shaker' | 'bells' | 'pad' | 'strings' | 'fill' | 'flute' | 'harp';

/**
 * The planet's own soundtrack, synthesised as it plays. It starts almost empty, and every
 * finished side quest adds its own instrument.
 */
const BPM = 96;
const STEP = 60 / BPM / 4;
const note = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** A five-note scale, the same notes as raag Bhupali. */
const SCALE = [0, 2, 4, 7, 9];
const deg = (d: number, root = 57) => root + SCALE[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5);
const CHORDS = [[0, 2, 3], [4, 6, 7], [3, 5, 7], [1, 3, 4]];
/** A slow answer to the lead, one long breath at a time. */
const FLUTE = Array.from({ length: 64 }, (_, i) => ({ 4: 4, 10: 5, 16: 7, 28: 6, 36: 5, 42: 4, 48: 2 })[i] ?? -1);
const LEAD = [7, -1, -1, 8, -1, 9, -1, -1, 7, -1, 5, -1, 6, -1, -1, -1, 5, -1, -1, 6, -1, 7, -1, 5, 4, -1, -1, -1, -1, -1, -1, -1];

export class Band {
  private ctx?: AudioContext;
  private out?: GainNode;
  private wet?: GainNode;
  private hiss?: AudioBuffer;
  private timer = 0;
  private step = 0;
  private when = 0;
  private origin = 0;
  readonly has = new Set<Instrument>();
  on = false;
  /** Louder near the radio. */
  private near = 0.5;

  /** 1 on each beat, fading to 0 before the next. Keeps time even when muted. */
  pulse(now: number) {
    const t = this.ctx && this.on ? this.ctx.currentTime - this.origin : now;
    const beat = 60 / BPM;
    return Math.exp(-(((t % beat) + beat) % beat) * 7);
  }

  /** The running sound system, for anything else that wants to be heard. Null until start(). */
  audio(): { ctx: AudioContext; out: GainNode } | null { return this.ctx && this.out ? { ctx: this.ctx, out: this.out } : null; }

  async start() {
    if (!this.ctx) {
      const c = new AudioContext();
      this.ctx = c;
      const squash = c.createDynamicsCompressor();
      squash.threshold.value = -16;
      squash.ratio.value = 5;
      this.out = c.createGain();
      this.out.gain.value = 0;
      this.out.connect(squash).connect(c.destination);
      this.wet = c.createGain();
      this.wet.gain.value = 0.3;
      const echo = c.createDelay(1), back = c.createGain(), soft = c.createBiquadFilter();
      echo.delayTime.value = STEP * 3;
      back.gain.value = 0.36;
      soft.frequency.value = 2400;
      this.wet.connect(echo).connect(soft).connect(back).connect(echo);
      soft.connect(this.out);
      this.hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    await this.ctx.resume();
    this.on = true;
    this.when = this.ctx.currentTime + 0.08;
    this.origin = this.when - this.step * STEP;
    clearInterval(this.timer);
    this.timer = window.setInterval(() => this.ahead(), 40);
    this.level();
  }
  stop() {
    this.on = false;
    clearInterval(this.timer);
    if (!this.ctx || !this.out) return;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    const c = this.ctx;
    window.setTimeout(() => { if (!this.on) c.suspend().catch(() => undefined); }, 400);
  }
  setNear(v: number) { if (Math.abs(v - this.near) > 0.02) { this.near = v; this.level(); } }
  private level() { if (this.ctx && this.out && this.on) this.out.gain.setTargetAtTime(0.32 + this.near * 0.34, this.ctx.currentTime, 0.3); }
  dispose() { clearInterval(this.timer); this.on = false; this.ctx?.close().catch(() => undefined); }

  private ahead() {
    const c = this.ctx!;
    // a tab that slept skips forward rather than playing everything it missed
    if (this.when < c.currentTime - 0.25) { const lost = Math.ceil((c.currentTime - this.when) / STEP); this.step += lost; this.when += lost * STEP; }
    while (this.when < c.currentTime + 0.16) { this.play(this.step, this.when); this.step++; this.when += STEP; }
  }

  private tone(t: number, f: number, len: number, vol: number, type: OscillatorType, o: { cut?: number; slide?: number; wet?: number; attack?: number } = {}) {
    const c = this.ctx!, osc = c.createOscillator(), g = c.createGain(), low = c.createBiquadFilter();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + len * 0.6);
    low.frequency.value = o.cut ?? 6000;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + (o.attack ?? 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(low).connect(g).connect(this.out!);
    if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; g.connect(w).connect(this.wet!); }
    osc.start(t);
    osc.stop(t + len + 0.03);
  }
  private noise(t: number, len: number, vol: number, f: number, q = 1, type: BiquadFilterType = 'bandpass') {
    const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.hiss!;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(b).connect(g).connect(this.out!);
    s.start(t, Math.random() * 0.8);
    s.stop(t + len + 0.02);
  }

  private play(step: number, t: number) {
    const s = step % 16, bar = Math.floor(step / 16), chord = CHORDS[bar % 4], has = this.has;
    // always there: a soft plucked figure
    if (s % 4 === 0 || s === 6 || s === 14) this.tone(t, note(deg(chord[(s >> 1) % 3], 57)), 0.5, 0.13, 'triangle', { cut: 1600, wet: 0.7 });
    if (has.has('kick') && (s === 0 || s === 8 || (s === 10 && bar % 2))) { this.tone(t, 140, 0.22, 0.62, 'sine', { slide: 44 }); this.noise(t, 0.012, 0.12, 2000); }
    if (has.has('hats') && s % 2 === 0) this.noise(t, s % 4 === 2 ? 0.07 : 0.03, 0.11, 9000, 1, 'highpass');
    if (has.has('bass') && [0, 3, 6, 8, 11, 14].includes(s)) this.tone(t, note(deg(chord[0], 33) + (s === 11 ? 12 : 0)), 0.24, 0.36, 'sawtooth', { cut: 420 });
    if (has.has('claps') && (s === 4 || s === 12)) { this.noise(t, 0.14, 0.3, 1700, 0.8); this.noise(t + 0.012, 0.09, 0.2, 2300, 0.8); }
    if (has.has('marimba') && (s === 2 || s === 5 || s === 10 || s === 13)) this.tone(t, note(deg(chord[s % 3] + 5, 57)), 0.3, 0.13, 'sine', { wet: 0.6 });
    if (has.has('chords') && s === 0) chord.forEach((d) => this.tone(t, note(deg(d, 57)), STEP * 15, 0.055, 'sawtooth', { cut: 900, attack: 0.1, wet: 0.3 }));
    if (has.has('arp')) this.tone(t, note(deg(chord[s % 3] + 5 + (s % 4 === 3 ? 5 : 0), 57)), 0.09, 0.05, 'square', { cut: 3200, wet: 0.35 });
    if (has.has('tabla') && [0, 2, 3, 6, 7, 10, 12, 14, 15].includes(s)) { const low = s === 0 || s === 6 || s === 12; this.tone(t, low ? 118 : 320, low ? 0.26 : 0.09, low ? 0.26 : 0.17, 'sine', { slide: low ? 82 : 290 }); this.noise(t, 0.02, 0.07, low ? 500 : 1900, 3); }
    if (has.has('shaker')) this.noise(t, 0.035, s % 4 === 0 ? 0.07 : 0.035, 5600, 2);
    const lead = LEAD[step % 32];
    if (has.has('lead') && lead >= 0) this.tone(t, note(deg(lead, 57)), 0.34, 0.12, 'square', { cut: 2000, wet: 0.6 });
    if (has.has('bells') && (s === 0 || s === 7) && bar % 2 === 0) { const f = note(deg(chord[2] + 10, 57)); this.tone(t, f, 1.2, 0.07, 'sine', { wet: 0.8 }); this.tone(t, f * 2.76, 0.5, 0.025, 'sine', { wet: 0.8 }); }
    if (has.has('pad') && s === 0 && bar % 2 === 0) [0, 3].forEach((d) => this.tone(t, note(deg(d + 5, 45)), STEP * 31, 0.06, 'triangle', { cut: 700, attack: 0.6 }));
    if (has.has('strings') && s === 8) chord.forEach((d, i) => this.tone(t, note(deg(d + 5, 57)), STEP * 10, 0.035, 'sawtooth', { cut: 1500, attack: 0.14 + i * 0.03, wet: 0.5 }));
    if (has.has('fill') && bar % 4 === 3 && s >= 10) this.tone(t, 210 - (s - 10) * 22, 0.2, 0.34, 'sine', { slide: 60 });
    const air = FLUTE[step % 64];
    if (has.has('flute') && air >= 0) { const f = note(deg(air, 69)); this.tone(t, f, STEP * 5, 0.075, 'sine', { attack: 0.07, wet: 0.7 }); this.noise(t, 0.16, 0.012, f * 2, 6); }
    if (has.has('harp') && bar % 2 === 1 && s < 8) this.tone(t, note(deg(chord[s % 3] + 5 * Math.floor(s / 3), 57)), 0.9, 0.07, 'triangle', { cut: 2600, wet: 0.6 });
  }

  /** Short noises the world makes. */
  fx(kind: 'step' | 'jump' | 'land' | 'pick' | 'win' | 'honk' | 'bark' | 'hit' | 'no' | 'talk' | 'scan' | 'eat' | 'boom' | 'splash' | 'boot' | 'click', v = 1) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime + 0.005;
    switch (kind) {
      case 'step': this.noise(t, 0.05, 0.05 * v, 380 + Math.random() * 200, 1.2); break;
      case 'splash': this.noise(t, 0.16, 0.1 * v, 1300, 0.7); break;
      case 'jump': this.tone(t, 250, 0.2, 0.12, 'square', { slide: 620, cut: 1800 }); break;
      case 'land': this.noise(t, 0.09, 0.16, 260, 1); break;
      case 'pick': this.tone(t, 660 * v, 0.09, 0.12, 'square', { cut: 3000 }); this.tone(t + 0.07, 990 * v, 0.14, 0.12, 'square', { cut: 3000 }); break;
      case 'win': [0, 2, 4, 5, 7, 9].forEach((d, i) => this.tone(t + i * 0.075, note(deg(d + 5)), 0.36, 0.14, 'square', { cut: 3400, wet: 0.7 })); break;
      case 'honk': [0, 0.2].forEach((d) => { this.tone(t + d, 392, 0.15, 0.16, 'sawtooth', { cut: 1700 }); this.tone(t + d, 494, 0.15, 0.16, 'sawtooth', { cut: 1700 }); }); break;
      case 'bark': [0, 0.17].forEach((d) => { this.tone(t + d, 520, 0.1, 0.26, 'sawtooth', { slide: 210, cut: 1500 }); this.noise(t + d, 0.06, 0.1, 900); }); break;
      case 'hit': this.noise(t, 0.2, 0.3 * v, 700, 0.6); this.tone(t, 180, 0.2, 0.3 * v, 'triangle', { slide: 60 }); break;
      case 'no': this.tone(t, 220, 0.14, 0.14, 'square', { cut: 1200 }); this.tone(t + 0.13, 165, 0.24, 0.14, 'square', { cut: 1200 }); break;
      case 'talk': this.tone(t, 300 + Math.random() * 260, 0.045, 0.06, 'square', { cut: 1900 }); break;
      case 'scan': this.tone(t, 180, 1.4, 0.1, 'sawtooth', { slide: 1500, cut: 2600, wet: 0.6 }); break;
      case 'eat': this.tone(t, 520, 0.07, 0.14, 'square', { slide: 900 }); break;
      case 'boom': this.noise(t, 0.9, 0.5, 240, 0.4); this.tone(t, 90, 0.7, 0.5, 'sine', { slide: 28 }); break;
      case 'boot': [0, 4, 7, 12].forEach((d, i) => this.tone(t + i * 0.03, note(57 + d), 1.3, 0.09, 'triangle', { wet: 0.7 })); break;
      case 'click': this.noise(t, 0.015, 0.12, 2600, 2); break;
    }
  }
  /** Rocket or engine rumble, called every frame it burns. */
  rumble(v: number) { if (this.ctx && this.on && v > 0.05) this.noise(this.ctx.currentTime, 0.09, 0.1 * v, 170 + Math.random() * 60, 0.6); }
}
