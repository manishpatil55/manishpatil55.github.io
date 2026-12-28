/**
 * A small circuit, and a pack of cars that learn it by crashing.
 *
 * They share one memory: a speed for each of 24 stretches of road, random at the start. Every car tries a slightly
 * different version of it. When one slides off, the memory slows down for that stretch and a little for the ones
 * before it, because that is where it should have braked. After a clean lap the quicker versions are kept.
 * Beat the Lap, the real project, does this with a neural network and 128 cars.
 */
const POINTS: [number, number][] = [[-4.6, 5.2], [0, 5.3], [4.6, 5.2], [7.3, 3.2], [7, -0.1], [4.5, -1.7], [3.4, -4.2], [0.6, -5.9], [-2.6, -4.7], [-3.9, -2.2], [-6.5, -1.1], [-7.7, 1.4], [-7, 4]];
export const NODES = 240;
export const CARS = 6;
const STRETCHES = 24;
const GRIP = 19, PULL = 8, BRAKE = 14;
/** Half the width of the road, in metres. */
export const HALF = 0.95;

export class Circuit {
  readonly at: { x: number; z: number; hx: number; hz: number; bend: number }[] = [];
  readonly length: number;
  constructor() {
    const n = POINTS.length, fine: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [-1, 0, 1, 2].map((k) => POINTS[(i + k + n) % n]);
      for (let s = 0; s < 60; s++) {
        const t = s / 60, f = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
        fine.push([f(0), f(1)]);
      }
    }
    const run = [0];
    for (let i = 1; i <= fine.length; i++) { const p = fine[i - 1], q = fine[i % fine.length]; run.push(run[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
    this.length = run[fine.length];
    for (let i = 0, k = 0; i < NODES; i++) {
      const want = (i / NODES) * this.length;
      while (run[k + 1] < want) k++;
      const p = fine[k], q = fine[(k + 1) % fine.length], t = (want - run[k]) / (run[k + 1] - run[k]);
      this.at.push({ x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, hx: 0, hz: 0, bend: 0 });
    }
    const step = this.length / NODES, near = (i: number) => this.at[(i + NODES) % NODES];
    this.at.forEach((p, i) => { const q = near(i + 1), o = near(i - 1), l = Math.hypot(q.x - o.x, q.z - o.z); p.hx = (q.x - o.x) / l; p.hz = (q.z - o.z) / l; });
    this.at.forEach((p, i) => { const q = near(i + 3), o = near(i - 3); p.bend = Math.abs(Math.atan2(o.hx * q.hz - o.hz * q.hx, o.hx * q.hx + o.hz * q.hz)) / (step * 6); });
  }
}

export type Racer = { distance: number; speed: number; /** seconds spent sliding, or -1 on the road */ slide: number; wait: number; time: number; /** has been on the road since the line */ whole: boolean; /** how its version of the memory differs */ twist: number[] };

export class School {
  readonly road: Circuit;
  readonly cars: Racer[];
  /** All they know. */
  memory: number[];
  crashes = 0;
  laps = 0;
  best: number | null = null;
  /** The furthest any of them has got round, from 0 to 1. */
  furthest = 0;
  private luck: () => number;

  constructor(road: Circuit, luck: () => number = Math.random) {
    this.road = road;
    this.luck = luck;
    this.memory = Array.from({ length: STRETCHES }, () => 7 + luck() * 9);
    this.cars = Array.from({ length: CARS }, (_, i) => ({ distance: 0, speed: 0, slide: -1, wait: i * 0.42, time: 0, whole: true, twist: this.idea() }));
  }

  /** A little curiosity. */
  private idea() { return this.memory.map(() => 1 + (this.luck() - 0.5) * 0.12); }

  /** Moves every car, and says which ones slid off or finished a lap. */
  step(dt: number) {
    const news: { car: number; what: 'crash' | 'lap'; time?: number }[] = [];
    this.cars.forEach((c, n) => {
      if (c.wait > 0) { c.wait -= dt; return; }
      if (c.slide >= 0) {
        c.slide += dt;
        c.speed *= Math.exp(-dt * 2.6);
        // it tries the same corner again, from a little way back
        if (c.slide > 0.8) Object.assign(c, { slide: -1, distance: Math.max(0, c.distance - this.road.length * 0.16), speed: 0, wait: this.luck() * 0.5, whole: false, twist: this.idea() });
        return;
      }
      c.time += dt;
      const i = Math.min(STRETCHES - 1, Math.floor((c.distance / this.road.length) * STRETCHES));
      c.speed += Math.max(-BRAKE * dt, Math.min(PULL * dt, this.memory[i] * c.twist[i] - c.speed));
      const bend = this.road.at[Math.floor((c.distance / this.road.length) * NODES) % NODES].bend;
      if (c.speed * c.speed * bend > GRIP) {
        // the blame spreads back over the stretches before the corner
        [0.76, 0.84, 0.93].forEach((k, back) => { const j = (i - back + STRETCHES) % STRETCHES; this.memory[j] = Math.min(this.memory[j], Math.max(c.speed, 4) * k); });
        c.slide = 0;
        this.crashes++;
        news.push({ car: n, what: 'crash' });
        return;
      }
      c.distance += c.speed * dt;
      this.furthest = Math.max(this.furthest, Math.min(1, c.distance / this.road.length));
      if (c.distance >= this.road.length) {
        const { time, whole } = c;
        if (whole) {
          this.laps++;
          if (this.best === null || time < this.best) { this.best = time; this.memory = this.memory.map((v, k) => Math.max(3, Math.min(18, v * c.twist[k] * 1.015))); }
          news.push({ car: n, what: 'lap', time });
        }
        Object.assign(c, { distance: c.distance - this.road.length, time: 0, whole: true, twist: this.idea() });
      }
    });
    return news;
  }
}
