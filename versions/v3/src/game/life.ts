import * as THREE from 'three';
import type { Extra, Host } from './extra';
import { INK, Kit, plain } from './kit';
import { dice, R, type PlaceId } from './planet';
import { ui } from './store';

/**
 * Everything that lives here without a job: people out walking, birds, butterflies, fireflies, fish, kites, weather.
 *
 * The planet is so small that the ground drops out of sight about 16 m away, so only what is near you is moved.
 */
const V = () => new THREE.Vector3();
const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const WATER = R - 0.5;

/** Many copies of one shape in one draw call. A copy that is hidden shrinks to nothing. */
class Crowd {
  readonly mesh: THREE.InstancedMesh;
  private m: Float32Array;
  private shown: boolean[];
  private some = 0;
  constructor(kit: Kit, n: number, group: THREE.Group, tints?: number[]) {
    this.mesh = new THREE.InstancedMesh(kit.geometry(), plain(), n);
    this.m = this.mesh.instanceMatrix.array as Float32Array;
    this.m.fill(0);
    this.shown = Array(n).fill(false);
    if (tints) for (let i = 0; i < n; i++) this.mesh.setColorAt(i, new THREE.Color(tints[i % tints.length]));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    group.add(this.mesh);
  }
  /** Stands copy i at `up` times `high`, facing `face`, which must be a tangent. */
  put(i: number, up: THREE.Vector3, face: THREE.Vector3, high: number, sx = 1, sy = 1, sz = 1) {
    S.crossVectors(up, face);
    const m = this.m, k = i * 16;
    m[k] = S.x * sx; m[k + 1] = S.y * sx; m[k + 2] = S.z * sx;
    m[k + 4] = up.x * sy; m[k + 5] = up.y * sy; m[k + 6] = up.z * sy;
    m[k + 8] = face.x * sz; m[k + 9] = face.y * sz; m[k + 10] = face.z * sz;
    m[k + 12] = up.x * high; m[k + 13] = up.y * high; m[k + 14] = up.z * high; m[k + 15] = 1;
    this.on(i);
  }
  set(i: number, t: THREE.Matrix4) { t.toArray(this.m, i * 16); this.on(i); }
  private on(i: number) {
    if (!this.shown[i]) { this.shown[i] = true; this.some++; this.mesh.visible = true; }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  hide(i: number) {
    if (!this.shown[i]) return;
    this.shown[i] = false;
    this.m.fill(0, i * 16, i * 16 + 15);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!--this.some) this.mesh.visible = false;
  }
}
const S = new THREE.Vector3(), A = V(), B = V(), C = V(), D = V();
const M = new THREE.Matrix4(), N = new THREE.Matrix4();

/** Turns `v` into a unit tangent at `up`. */
const flat = (v: THREE.Vector3, up: THREE.Vector3) => v.addScaledVector(up, -v.dot(up)).normalize();
/** The point `x` and `z` metres from `up`, along two tangents. */
const near = (up: THREE.Vector3, side: THREE.Vector3, face: THREE.Vector3, x: number, z: number, out: THREE.Vector3) => out.copy(up).multiplyScalar(R).addScaledVector(side, x).addScaledVector(face, z).normalize();
/** A spot `far` metres from `up`, `turn` radians round from `face`. */
const around = (up: THREE.Vector3, face: THREE.Vector3, turn: number, far: number, out: THREE.Vector3) => near(up, S.crossVectors(up, face), face, Math.sin(turn) * far, Math.cos(turn) * far, out);

const LINES = [
  'I have walked round the whole planet eleven times. It is Tuesday.',
  'I asked the robot for directions. It told me who made the planet.',
  'If you see Moti, that is a dog. If Moti sees you, that is a friend for life.',
  'Do you know the way to the résumé? Nobody ever goes straight there.',
  'Lovely evening. It is always evening, if you walk fast enough.',
];
type Walker = { a: THREE.Vector3; n: THREE.Vector3; from: number; to: number; s: number; way: number; off: number; aside: number; step: number; hop: number; pace: number; face: THREE.Vector3; up: THREE.Vector3; rest: number; seen: boolean };
type Bird = { from: THREE.Vector3; to: THREE.Vector3; fromHigh: number; toHigh: number; late: number; high: number; face: THREE.Vector3; seed: number };
type Flock = { birds: Bird[]; home: THREE.Vector3; t: number; len: number; still: boolean };
type Bug = { at: THREE.Vector3; ground: number; seed: number; on: boolean; day: boolean };

const PEOPLE = 16, FLOCKS = 2, BIRDS = 9, BUGS = 26, DROPS = 130, KITES = 4;

export class Life implements Extra {
  private host: Host;
  private group = new THREE.Group();
  private r = dice(21);
  private was = V();
  private speed = 0;
  private first = true;

  private walkers: Walker[] = [];
  private bodies: Crowd;
  private heads: Crowd;
  private legs: Crowd;
  private shades: Crowd;
  private line = 0;
  private hush = 6;

  private flocks: Flock[] = [];
  private birds: Crowd;
  private perches: THREE.Vector3[] = [];

  private bugs: Bug[] = [];
  private butterflies: Crowd;
  private fireflies: Crowd;

  private ponds: { dir: THREE.Vector3; side: THREE.Vector3; face: THREE.Vector3; wide: number }[] = [];
  private fish: Crowd;
  private leap = { t: 9, next: 2, at: V(), face: V() };

  private kites: Crowd;
  private strings: Crowd;

  private star: THREE.Mesh;
  private fall = { t: 9, next: 14, from: V(), to: V() };

  private rain: Crowd;
  private drops: { up: THREE.Vector3; face: THREE.Vector3; ground: number; high: number; speed: number; on: boolean }[] = [];
  private shower = { next: 75, left: 0 };

  constructor(host: Host) {
    this.host = host;
    const g = this.group, planet = host.planet, r = this.r;

    // people: a shirt that can be any colour, a head with hands, and two legs
    this.bodies = new Crowd(new Kit().cyl(0.27, 0.36, 0.72, 0xffffff, { y: 0.58 }, 7).box(0.15, 0.5, 0.2, 0xe6e0ee, { x: 0.38, y: 1 }).box(0.15, 0.5, 0.2, 0xe6e0ee, { x: -0.38, y: 1 }), PEOPLE, g, [INK.rani, INK.marigold, INK.peacock, 0xa8e08a, 0xff8a3a, 0xc9b3ff, 0xfff0cf]);
    const head = new Kit().box(0.5, 0.46, 0.46, 0xa8693f, { y: 0.24 }).box(0.56, 0.2, 0.52, 0x4b3560, { y: 0.48, z: -0.03 }).box(0.56, 0.36, 0.16, 0x4b3560, { y: 0.32, z: -0.22 });
    for (const x of [0.12, -0.12]) head.box(0.08, 0.1, 0.03, 0x1a1024, { x, y: 0.24, z: 0.235 });
    this.heads = new Crowd(head, PEOPLE, g);
    this.legs = new Crowd(new Kit().box(0.19, 0.5, 0.23, 0x5a4fae, { y: -0.24 }).box(0.2, 0.12, 0.34, 0xf4ead6, { y: -0.53, z: 0.05 }), PEOPLE * 2, g);
    this.shades = new Crowd(new Kit().dome(0.85, 0xffffff, { y: 0 }, 0.42).rod(0.03, 0.9, 0x43336b, { y: -0.1 }), PEOPLE, g, [INK.marigold, INK.rani, INK.peacock]);
    [...planet.roads].map((x) => ({ x, k: r() })).sort((a, b) => a.k - b.k).slice(0, PEOPLE).forEach(({ x: [a, b, n] }, i) => {
      const long = a.angleTo(b) * R, from = 9, to = long - 9;
      this.walkers.push({ a, n, from, to, s: from + r() * Math.max(0, to - from), way: i % 2 ? 1 : -1, off: 0.85, aside: 0, step: r() * 9, hop: 0, pace: 1.1 + r() * 0.7, face: V(), up: V(), rest: 0, seen: false });
      this.walkers[i].face.crossVectors(n, a).multiplyScalar(this.walkers[i].way);
    });

    // birds: one bent sheet, and squeezing it up and down is a wing beat
    const bird = new Kit().box(0.14, 0.13, 0.46, 0x6d5f96).box(0.12, 0.12, 0.14, 0xfff0cf, { z: 0.27, y: 0.05 }).box(0.05, 0.04, 0.12, INK.marigold, { z: 0.38, y: 0.03 });
    for (const x of [1, -1]) bird.box(0.46, 0.05, 0.28, 0x9a8fd0, { x: x * 0.26, y: 0.1, rz: x * 0.55 });
    this.birds = new Crowd(bird, FLOCKS * BIRDS, g, [0xffffff, 0xffe0c0, 0xd8f0ff]);
    for (let i = 0; i < 900 && this.perches.length < 70; i++) {
      const y = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - y * y), d = V().set(Math.cos(a) * s, y, Math.sin(a) * s);
      const road = planet.roadAt(d);
      if (road < 2.6 || road > 7 || planet.wet(d) || planet.colliders.some((c) => c.dir.angleTo(d) * R < c.r + 1.6) || Object.values(planet.places).some((p) => p.up.angleTo(d) * R < 9)) continue;
      this.perches.push(d);
    }
    for (let f = 0; f < FLOCKS; f++) {
      const home = this.perch(host.up(), 18 + f * 10, 40 + f * 12);
      const flock: Flock = { birds: [], home, t: 1, len: 1, still: false };
      for (let i = 0; i < BIRDS; i++) flock.birds.push({ from: V(), to: V(), fromHigh: 0, toHigh: 0, late: r() * 0.25, high: 5 + r() * 4, face: V().set(r() - 0.5, r() - 0.5, r() - 0.5), seed: r() * 9 });
      this.settle(flock, home);
      this.flocks.push(flock);
    }

    const wings = new Kit();
    for (const x of [1, -1]) wings.box(0.26, 0.02, 0.24, 0xffffff, { x: x * 0.14, y: 0.07, z: 0.06, rz: x * 0.5, glow: 0.35 }).box(0.18, 0.02, 0.18, 0xffe9a0, { x: x * 0.11, y: 0.05, z: -0.12, rz: x * 0.5, glow: 0.35 });
    this.butterflies = new Crowd(wings, BUGS, g, [INK.marigold, INK.rani, INK.peacock, 0xffffff, 0xff8a3a]);
    this.fireflies = new Crowd(new Kit().ball(0.1, 0xeaff7a, { glow: 1 }, 0), BUGS, g, [0xffffff, 0xfff0a0, 0xc8ffb0]);
    for (let i = 0; i < BUGS; i++) this.bugs.push({ at: V(), ground: R, seed: r() * 40, on: false, day: true });

    // the ponds are where the planet puts them: by the lake, and between two sets of three places
    const mid = (...ids: PlaceId[]) => ids.reduce((v, id) => v.add(planet.places[id].up), V()).normalize();
    [planet.places.lake.dir(-7, -6), mid('track', 'easel', 'board'), mid('home', 'radio', 'dog')].forEach((dir, i) => {
      const face = flat(V().set(0.3, 0.9, 0.2), dir);
      this.ponds.push({ dir, face, side: V().crossVectors(dir, face), wide: [4, 3.4, 2][i] });
    });
    this.fish = new Crowd(new Kit().ball(0.24, 0xff8a3a, { glow: 0.3 }, 0).ball(0.18, 0xffd873, { z: 0.24, glow: 0.3 }, 0).box(0.06, 0.36, 0.24, INK.rani, { z: -0.32, glow: 0.3 }), 1, g);

    const kite = new Kit().add(new THREE.OctahedronGeometry(1).scale(1, 1.25, 0.07), 0xffffff, { glow: 0.45 }).box(0.12, 2.3, 0.1, 0x43336b).box(1.9, 0.12, 0.1, 0x43336b);
    for (let i = 0; i < 5; i++) kite.box(0.5 - i * 0.05, 0.16, 0.06, [INK.marigold, INK.cream][i % 2], { y: -1.6 - i * 0.6, x: Math.sin(i * 1.3) * 0.25, rz: i % 2 ? 0.5 : -0.5, glow: 0.5 });
    this.kites = new Crowd(kite, KITES, g, [INK.rani, INK.marigold, INK.peacock, 0xa8e08a]);
    this.strings = new Crowd(new Kit().block(0.05, 1, 0.05, 0xfff0cf, { glow: 0.3 }), KITES, g);
    this.fly(0);

    this.star = new Kit().add(new THREE.ConeGeometry(0.55, 16, 5).rotateX(-Math.PI / 2).translate(0, 0, -8), 0xfff6d8, { glow: 1 }).ball(0.8, 0xffffff, { glow: 1 }, 0).mesh();
    this.star.matrixAutoUpdate = false;
    this.star.frustumCulled = false;
    this.star.visible = false;
    g.add(this.star);

    this.rain = new Crowd(new Kit().box(0.05, 0.75, 0.05, 0x9adcf2, { glow: 0.55 }), DROPS, g);
    for (let i = 0; i < DROPS; i++) this.drops.push({ up: V(), face: V(), ground: R, high: -1, speed: 15 + r() * 5, on: false });

    this.was.copy(host.up());
    host.scene.add(g);
  }

  update(dt: number, t: number) {
    const h = this.host, me = h.up(), go = h.playing() && !h.calm;
    const step = me.angleTo(this.was) * R;
    this.was.copy(me);
    // a big jump is the notice board sending you somewhere, not speed
    this.speed += ((step < 4 && dt > 0 ? step / dt : 0) - this.speed) * Math.min(1, dt * 8);
    this.people(dt, t, me);
    if (!h.calm) {
      this.flight(dt, me, go);
      this.flutter(dt, t, me, go);
      this.pond(dt, me, go);
      this.fly(t);
      this.sky(dt, me, go);
      this.weather(dt, me, go);
    } else if (this.first) this.flight(0, me, false);
    this.first = false;
  }

  // ---------------------------------------------------------------- people

  private people(dt: number, t: number, me: THREE.Vector3) {
    const h = this.host, calm = h.calm, drive = h.driving(), playing = h.playing();
    this.hush -= dt;
    this.walkers.forEach((w, i) => {
      const long = w.s / R;
      w.up.copy(w.a).multiplyScalar(Math.cos(long)).addScaledVector(A.crossVectors(w.n, w.a), Math.sin(long));
      const far = w.up.angleTo(me) * R;
      if (far > 38) {
        if (w.seen) { w.seen = false; [this.bodies, this.heads, this.shades].forEach((c) => c.hide(i)); this.legs.hide(i * 2); this.legs.hide(i * 2 + 1); }
        return;
      }
      if (calm && w.seen && far > 6) return;
      w.seen = true;

      // off the road when something with a horn comes along
      const own = w.way;
      if (drive && far < 7 + this.speed * 0.6 && this.speed > 3) { if (!w.aside) w.hop = 1; w.aside = 1.2; }
      w.aside = Math.max(0, w.aside - dt);
      w.off += clamp((w.aside ? 2.7 : far < 1.1 && !drive ? 1.7 : 0.85) - w.off, -dt * 5, dt * (w.aside ? 7 : 2));
      w.hop = Math.max(0, w.hop - dt * 2.6);
      const stop = calm || (far < 4.6 && playing) || w.aside > 0;
      w.rest = Math.max(0, w.rest - dt);
      if (!stop && !w.rest) {
        w.s += w.way * w.pace * dt;
        w.step += dt * w.pace * 4.6;
        if (w.s > w.to || w.s < w.from) { w.s = clamp(w.s, w.from, Math.max(w.from, w.to)); w.way = -w.way; w.rest = 1.5; w.off = -w.off; }
      }
      w.up.addScaledVector(w.n, (w.off * own) / R).normalize();

      const want = stop && (far < 9 || w.aside) ? A.copy(me) : A.crossVectors(w.n, w.up).multiplyScalar(w.way);
      flat(want, w.up);
      w.face.lerp(want, calm ? 1 : Math.min(1, dt * 7));
      // turning right round passes through nothing, so give it a push
      if (w.face.lengthSq() < 0.05) w.face.addScaledVector(w.n, 0.3);
      flat(w.face, w.up);

      const ground = R + (Math.abs(w.off) > 1.35 ? Math.max(-0.5, h.planet.height(w.up)) : 0), moving = !stop && !w.rest;
      const swing = moving ? Math.sin(w.step) : 0, lift = Math.sin(w.hop * Math.PI) * 0.5 + (moving ? Math.abs(Math.cos(w.step)) * 0.06 : 0);
      this.bodies.put(i, w.up, w.face, ground + lift);
      const nod = stop && far < 5 && !calm ? Math.sin(t * 2.2 + i) * 0.04 : 0;
      this.heads.put(i, w.up, w.face, ground + lift + 1.3 + nod);
      N.makeBasis(S.crossVectors(w.up, w.face), w.up, w.face).setPosition(w.up.x * (ground + lift), w.up.y * (ground + lift), w.up.z * (ground + lift));
      for (const k of [0, 1]) this.legs.set(i * 2 + k, M.makeRotationX((k ? 1 : -1) * swing * 0.75).setPosition(k ? 0.14 : -0.14, 0.6, 0).premultiply(N));
      if (this.shower.left > 0) this.shades.put(i, w.up, w.face, ground + lift + 2.15); else this.shades.hide(i);

      // each line is said once, and never over somebody else
      if (far < 3.4 && playing && !drive && this.hush < 0 && this.line < LINES.length && this.speed < 5) {
        const s = ui.get();
        if (!s.card && !s.run && !s.action) {
          this.hush = 40;
          h.say('Passer-by', LINES[this.line++], () => h.spot(w.up, 2.5));
        }
      }
    });
  }

  // ---------------------------------------------------------------- birds

  /** A free place on the ground between `least` and `most` metres away, ahead of you if there is one. */
  private perch(from: THREE.Vector3, least: number, most: number, away?: THREE.Vector3) {
    let best = this.perches[0], score = 1e9;
    for (const p of this.perches) {
      const d = p.angleTo(from) * R, mark = Math.max(0, least - d) * 3 + Math.max(0, d - most) * 3 + (away ? Math.max(0, 22 - p.angleTo(away) * R) * 4 : 0) + this.r() * 12;
      if (mark < score && !this.flocks.some((f) => f.home === p)) { score = mark; best = p; }
    }
    return best;
  }

  /** Chooses where every bird of a flock comes down. */
  private settle(f: Flock, home: THREE.Vector3) {
    const face = flat(A.set(0.4, 0.2, 0.9), home), side = B.crossVectors(home, face);
    f.home = home;
    for (const b of f.birds) {
      b.from.copy(b.to);
      b.fromHigh = b.toHigh;
      const a = this.r() * TAU, d = 0.5 + this.r() * 1.7;
      near(home, side, face, Math.cos(a) * d, Math.sin(a) * d, b.to);
      b.toHigh = R + Math.max(-0.5, this.host.planet.height(b.to));
    }
  }

  private flight(dt: number, me: THREE.Vector3, go: boolean) {
    this.flocks.forEach((f, k) => {
      const far = f.home.angleTo(me) * R, sitting = f.t >= 1;
      if (sitting && go && far < 6.5 + this.speed * 0.35) {
        const next = this.perch(me, 24, 44, me);
        f.len = 2.2 + (next.angleTo(f.home) * R) / 11;
        this.settle(f, next);
        f.t = 0;
        this.host.fx('step', 0.6);
      } else if (sitting && go && far > 62) {
        // out of sight behind the planet, so nobody sees them move closer
        this.settle(f, this.perch(me, 30, 46));
        f.still = false;
      }
      if (f.t >= 1 && f.still) return;
      f.t = Math.min(1, f.t + dt / f.len);
      f.still = f.t >= 1;
      f.birds.forEach((b, i) => {
        const id = k * BIRDS + i, u = clamp((f.t - b.late * 0.3) / (1 - b.late * 0.3 - (0.25 - b.late) * 0.4), 0, 1);
        if (u >= 1 || u <= 0) {
          const down = u >= 1 ? b.to : b.from;
          flat(b.face, down);
          this.birds.put(id, down, b.face, (u >= 1 ? b.toHigh : b.fromHigh) + 0.12, 0.6, 0.55, 1);
          return;
        }
        const e = u * u * (3 - 2 * u), turn = b.from.angleTo(b.to), s = Math.sin(turn) || 1;
        A.copy(b.from).multiplyScalar(Math.sin((1 - e) * turn) / s).addScaledVector(b.to, Math.sin(e * turn) / s);
        // they weave a little on the way
        B.crossVectors(b.from, b.to).normalize();
        A.addScaledVector(B, (Math.sin(u * 9 + b.seed) * Math.sin(u * Math.PI) * 2) / R).normalize();
        flat(b.face.copy(b.to).sub(b.from), A);
        const high = b.fromHigh + (b.toHigh - b.fromHigh) * e + Math.pow(Math.sin(u * Math.PI), 0.7) * b.high + 0.12;
        this.birds.put(id, A, b.face, high, 1.15, Math.sin(f.t * f.len * 21 + b.seed) * 1.5, 1.1);
      });
    });
  }

  // ---------------------------------------------------------------- butterflies by day, fireflies by night

  private flutter(dt: number, t: number, me: THREE.Vector3, go: boolean) {
    const h = this.host;
    if (!h.playing() && !this.bugs.some((b) => b.on)) return;
    let tries = 2;
    this.bugs.forEach((b, i) => {
      if (go && tries && (!b.on || b.at.angleTo(me) * R > 17)) {
        tries--;
        if (b.on) (b.day ? this.butterflies : this.fireflies).hide(i);
        // mostly ahead, so you walk into them
        around(me, flat(C.copy(h.face()), me), (this.r() - 0.5) * 3.6, 5 + this.r() * 11, D);
        b.on = !h.planet.wet(D);
        if (!b.on) return;
        b.at.copy(D);
        b.ground = R + h.planet.height(D);
        b.day = D.dot(h.planet.sun) > -0.06;
      }
      if (!b.on) return;
      const s = b.seed, wide = b.day ? 1.6 : 1.1;
      B.set(Math.sin(t * 0.9 + s) + Math.sin(t * 2.3 + s * 3) * 0.5, Math.sin(t * 1.1 + s * 2), Math.cos(t * 0.8 + s * 1.7) + Math.cos(t * 2.1 + s) * 0.5).multiplyScalar(wide / R);
      A.copy(b.at).add(B).normalize();
      flat(C.set(Math.cos(t * 0.7 + s), Math.sin(t * 0.9 + s * 2), -Math.sin(t * 0.8 + s)), A);
      const high = b.ground + (b.day ? 1 : 1.3) + Math.sin(t * 1.7 + s) * 0.5;
      if (b.day) this.butterflies.put(i, A, C, high, 1, Math.sin(t * 17 + s * 5) * 1.7, 1);
      else { const on = clamp(Math.sin(t * 1.9 + s * 6) * 1.6 + 0.5, 0, 1.25); this.fireflies.put(i, A, C, high, on, on, on); }
    });
  }

  // ---------------------------------------------------------------- fish

  private pond(dt: number, me: THREE.Vector3, go: boolean) {
    const l = this.leap;
    if (l.t < 1) {
      l.t = Math.min(1, l.t + dt / 0.85);
      const s = l.t * 2 - 1;
      B.crossVectors(l.at, l.face);
      near(l.at, B, l.face, 0, s * 1.3, A);
      const high = WATER + (1 - s * s) * 1.5 - 0.2;
      N.makeBasis(C.crossVectors(A, flat(D.copy(l.face), A)), A, D).setPosition(A.x * high, A.y * high, A.z * high);
      if (l.t < 1) this.fish.set(0, N.multiply(M.makeRotationX(s * 1.1))); else { this.fish.hide(0); this.splash(A); }
      return;
    }
    if (!go) return;
    l.next -= dt;
    if (l.next > 0) return;
    l.next = 1.6 + this.r() * 3.4;
    const p = this.ponds.find((q) => q.dir.angleTo(me) * R < 26);
    if (!p) return;
    const a = this.r() * TAU, d = Math.sqrt(this.r()) * p.wide;
    near(p.dir, p.side, p.face, Math.cos(a) * d, Math.sin(a) * d, l.at);
    if (this.host.planet.height(l.at) > -1) return;
    l.face.copy(p.side).multiplyScalar(this.r() - 0.5).addScaledVector(p.face, this.r() - 0.5);
    flat(l.face, l.at);
    l.t = 0;
    this.splash(near(l.at, B.crossVectors(l.at, l.face), l.face, 0, -1.3, A));
  }
  private splash(d: THREE.Vector3) {
    this.host.burst(C.copy(d).multiplyScalar(WATER + 0.1), 5, [0x9ff0ff, 0xffffff], 2.2, 7, 0.12);
    if (d.angleTo(this.host.up()) * R < 14) this.host.fx('splash', 0.35);
  }

  // ---------------------------------------------------------------- the sky

  /** Four kites on long strings from the rooftops of the market. */
  private fly(t: number) {
    const m = this.host.planet.places.market;
    if (t && m.up.angleTo(this.host.up()) * R > 58) return;
    const v = this.host.calm ? 0 : t;
    for (let i = 0; i < KITES; i++) {
      const a = [0.3, 1.2, 1.9, 2.75][i], root = m.dir(Math.cos(a) * 6.2, -Math.sin(a) * 6.2 - 0.6), low = R + 3.6;
      const x = Math.cos(a) * (9 + i) + Math.sin(v * 0.5 + i * 2) * 1.6, z = -Math.sin(a) * (8 + i) - 3 + Math.sin(v * 0.37 + i) * 1.4, high = R + 11 + (i % 3) * 1.8 + Math.sin(v * 0.8 + i * 3) * 0.8;
      const top = m.dir(x, z);
      flat(A.copy(m.front).addScaledVector(m.side, Math.sin(v * 0.9 + i) * 0.5), top);
      this.kites.put(i, top, A, high);
      // a string is a thin rod stretched from one end to the other
      B.copy(root).multiplyScalar(low);
      C.copy(top).multiplyScalar(high).sub(B);
      const long = C.length();
      C.divideScalar(long);
      D.crossVectors(C, m.front).normalize();
      N.makeBasis(D, C, S.crossVectors(D, C)).setPosition(B).multiply(M.makeScale(1, long, 1));
      this.strings.set(i, N);
    }
  }

  private sky(dt: number, me: THREE.Vector3, go: boolean) {
    const f = this.fall;
    if (f.t < 1) {
      f.t = Math.min(1, f.t + dt / 1.1);
      this.star.visible = f.t < 1;
      A.lerpVectors(f.from, f.to, f.t);
      flat(B.copy(f.to).sub(f.from), C.copy(A).normalize());
      const s = Math.sin(f.t * Math.PI);
      N.makeBasis(D.crossVectors(C, B), C, B).setPosition(A).multiply(M.makeScale(s, s, s));
      this.star.matrix.copy(N);
      this.star.matrixWorldNeedsUpdate = true;
      return;
    }
    if (!go || me.dot(this.host.planet.sun) > 0.02) return;
    f.next -= dt;
    if (f.next > 0) return;
    f.next = 18 + this.r() * 30;
    f.t = 0;
    // it crosses in front of you, low enough to be in the picture
    const face = flat(A.copy(this.host.face()), me), side = B.crossVectors(me, face), way = this.r() < 0.5 ? 1 : -1;
    const at = (x: number, y: number, out: THREE.Vector3) => out.copy(me).multiplyScalar(R + y).addScaledVector(face, 85).addScaledVector(side, x);
    at(-way * 42, 23, f.from);
    at(way * 26, 9, f.to);
  }

  /** Now and then a short shower. Everyone out walking has an umbrella. */
  private weather(dt: number, me: THREE.Vector3, go: boolean) {
    const w = this.shower;
    if (go) {
      if (w.left > 0) w.left -= dt;
      else if ((w.next -= dt) < 0) { w.left = 13 + this.r() * 6; w.next = 100 + this.r() * 80; }
    }
    const full = go && w.left > 1.5;
    let more = full ? 7 : 0;
    this.drops.forEach((d, i) => {
      if (!d.on) {
        if (!more) return;
        more--;
        around(me, flat(C.copy(this.host.face()), me), (this.r() - 0.5) * TAU, 1.5 + this.r() * 13, d.up);
        flat(d.face.copy(C), d.up);
        d.ground = Math.max(WATER, R + this.host.planet.height(d.up));
        d.high = 9 + this.r() * 4;
        d.on = true;
      }
      d.high -= d.speed * dt;
      if (d.high < 0.3) { d.on = false; this.rain.hide(i); return; }
      this.rain.put(i, d.up, d.face, d.ground + d.high);
    });
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); });
  }
}
