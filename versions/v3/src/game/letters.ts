import * as THREE from 'three';
import type { Extra, Host } from './extra';
import { INK, paint } from './kit';
import { R, dice, type PlaceId, type Planet } from './planet';
import { ui } from './store';

/** Everything the planet is written with: the 95 printable ASCII characters, each hidden on it once. */
export const ALL = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
const SAVED = 'side-quests-letters-found';

// ---------------------------------------------------------------- what they look like

/** Five columns of seven dots for each character, the lowest bit on top, like the first computer screens. */
const DOTS =
  '7f4141417f00005f00000007000700147f147f14242a7f2a12231308646236495522500008070300001c2241000041221c0014083e081408083e0808005030000008080808080060600000' +
  '20100804023e5149453e00427f400042615149462141454b311814127f1027454545393c4a49493001710905033649494936064949291e0036360000005636000008142241001414141414' +
  '00412214080201510906324979413e7e1111117e7f494949363e414141227f4141221c7f494949417f090909013e4149497a7f0808087f00417f41002040413f017f081422417f40404040' +
  '7f020c027f7f0408107f3e4141413e7f090909063e4151215e7f09192946464949493101017f01013f4040403f1f2040201f3f4038403f631408146307087008076151494543007f414100' +
  '02040810200041417f00040201020440404040400001020400205454547f7f484444383844444420384444487f3854545418087e0901020c5252523e7f0804047800447d40002040443d00' +
  '7f1028440000417f40007c041804787c0804047838444444387c14141408081414187c7c080404084854545420043f4440203c4040207c1c2040201c3c4030403c44281028440c5050503c' +
  '4464544c44000836410000007f000000413608000804081008';

/** Whether a character has a dot in a column (0 to 4) and a row (0 to 6, from the top). The space is an empty box. */
export function dot(char: string, x: number, y: number) {
  if (x < 0 || x > 4 || y < 0 || y > 6) return false;
  const at = ((char.charCodeAt(0) - 32) * 5 + x) * 2;
  return ((parseInt(DOTS.slice(at, at + 2), 16) >> y) & 1) === 1;
}

const DOT = 0.25, DEEP = 0.19;

/** Every character as solid blocks in one geometry. Where each one stands comes from a small table, so all of them are one drawing. */
function solids(colors: number[]) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], who: number[] = [];
  const quad = (id: number, n: [number, number, number], p: number[][], c: number[], beam = 0) => {
    // corners go anticlockwise seen from outside
    const e = [0, 1, 2].map((k) => p[1][k] - p[0][k]), f = [0, 1, 2].map((k) => p[2][k] - p[0][k]);
    const out = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    const q = out < 0 ? [p[0], p[3], p[2], p[1]] : p;
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); nor.push(...n); col.push(...c); who.push(id, beam); }
  };
  ALL.forEach((char, id) => {
    const c = new THREE.Color(colors[id]), empty = char === ' ';
    const face = [c.r, c.g, c.b, empty ? 0.25 : 0.62], edge = [c.r * 0.5, c.g * 0.5, c.b * 0.55, empty ? 0.1 : 0.35];
    const X = (x: number) => (x - 2.5) * DOT, Y = (y: number) => (3.5 - y) * DOT;
    /** Finds unbroken rows of n where `on` holds. */
    const runs = (n: number, on: (i: number) => boolean, use: (from: number, to: number) => void) => {
      for (let i = 0; i < n; i++) { if (!on(i)) continue; const a = i; while (i < n && on(i)) i++; use(a, i); }
    };
    for (let y = 0; y < 7; y++) {
      runs(5, (x) => dot(char, x, y), (a, b) => { for (const z of [DEEP, -DEEP]) quad(id, [0, 0, Math.sign(z)], [[X(a), Y(y), z], [X(b), Y(y), z], [X(b), Y(y + 1), z], [X(a), Y(y + 1), z]], face); });
      for (const s of [-1, 1]) runs(5, (x) => dot(char, x, y) && !dot(char, x, y + s), (a, b) => { const h = Y(s < 0 ? y : y + 1); quad(id, [0, -s, 0], [[X(a), h, DEEP], [X(b), h, DEEP], [X(b), h, -DEEP], [X(a), h, -DEEP]], edge); });
    }
    for (let x = 0; x < 5; x++) for (const s of [-1, 1]) runs(7, (y) => dot(char, x, y) && !dot(char, x + s, y), (a, b) => { const w = X(s < 0 ? x : x + 1); quad(id, [s, 0, 0], [[w, Y(a), DEEP], [w, Y(b), DEEP], [w, Y(b), -DEEP], [w, Y(a), -DEEP]], edge); });
    // a thin beam over it, which stays shut until it has been earned. The space keeps its secret.
    if (!empty) for (const turn of [0, 1]) quad(id, turn ? [1, 0, 0] : [0, 0, 1], [[-1, 1.3], [1, 1.3], [1, 10], [-1, 10]].map(([a, h]) => (turn ? [0, h, a * 0.09] : [a * 0.09, h, 0])), [c.r, c.g, c.b, 0.8], 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 4));
  g.setAttribute('aWho', new THREE.Float32BufferAttribute(who, 2));
  return g;
}

/** Each character stands up from its own spot and turns to you, swaying a little so you see it is solid. */
const vertex = /* glsl */ `
attribute vec4 aCol;
attribute vec2 aWho;
varying vec4 vCol;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
uniform highp sampler2D tWhere;
uniform float uTime;
uniform float uBeat;
uniform float uMove;
uniform float uBeam;
void main() {
  int i = int(aWho.x + 0.5);
  vec4 a = texelFetch(tWhere, ivec2(i, 0), 0);
  vec4 b = texelFetch(tWhere, ivec2(i, 1), 0);
  vec3 c = (modelMatrix * vec4(a.xyz, 1.0)).xyz;
  vec3 u = normalize(mat3(modelMatrix) * b.xyz + vec3(0.0, 1e-6, 0.0));
  vec3 f = cameraPosition - c;
  float far = length(f);
  f -= u * dot(f, u);
  f = normalize(f + vec3(1e-5, 0.0, 0.0));
  vec3 s = cross(u, f);
  float w = sin(uTime * 0.95 + b.w) * 0.6 * uMove;
  vec3 s2 = s * cos(w) - f * sin(w);
  vec3 f2 = cross(s2, u);
  if (aWho.y > 0.5) {
    float on = uBeam * step(0.01, a.w) * (1.0 - smoothstep(32.0, 44.0, far));
    c += (s * position.x + f * position.z + u * position.y) * on;
    vN = f;
  } else {
    vec3 p = position * a.w * (1.0 + uBeat * 0.07 * uMove);
    p.y += sin(uTime * 1.7 + b.w) * 0.1 * uMove * min(a.w, 1.0);
    c += s2 * p.x + u * p.y + f2 * p.z;
    vN = s2 * normal.x + u * normal.y + f2 * normal.z;
  }
  vCol = aCol;
  vUv = vec2(0.0);
  vW = c;
  gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.0);
}`;

// ---------------------------------------------------------------- where they are

/** How a character is reached. */
export type Way = 'walk' | 'jump' | 'moon' | 'chase';
export type Hidden = { char: string; dir: THREE.Vector3; high: number; way: Way; color: number; group: string };

/** A road you can follow round and round, for the two that run away. */
export class Loop {
  readonly length: number;
  private legs: { from: THREE.Vector3; axis: THREE.Vector3; long: number }[] = [];
  constructor(planet: Planet, ids: PlaceId[]) {
    ids.forEach((id, i) => {
      const a = planet.places[id].up, b = planet.places[ids[(i + 1) % ids.length]].up;
      this.legs.push({ from: a, axis: new THREE.Vector3().crossVectors(a, b).normalize(), long: a.angleTo(b) * R });
    });
    this.length = this.legs.reduce((n, l) => n + l.long, 0);
  }
  at(metres: number, out = new THREE.Vector3()) {
    let m = ((metres % this.length) + this.length) % this.length;
    for (const l of this.legs) { if (m <= l.long) return out.copy(l.from).applyAxisAngle(l.axis, m / R); m -= l.long; }
    return out.copy(this.legs[0].from);
  }
}
export const LOOPS: Record<string, PlaceId[]> = {
  g: ['home', 'dog', 'easel', 'board', 'summary', 'track'],
  o: ['robot', 'cinema', 'market', 'arcade', 'rocket', 'lake'],
};

const FLOAT = 1.25;
const vec = () => new THREE.Vector3();

/** Hides all 95. The same planet gives the same places, so everyone looks for the same ones. */
export function hide(planet: Planet): Hidden[] {
  const all: Hidden[] = [], p = planet.places, r = dice(95);
  const gap = (a: THREE.Vector3, b: THREE.Vector3) => a.angleTo(b) * R;
  const step = (d: THREE.Vector3, turn: number, metres: number) => {
    const side = vec().set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize();
    return d.clone().addScaledVector(side.applyAxisAngle(d, turn), Math.tan(metres / R)).normalize();
  };
  const slope = (d: THREE.Vector3) => { const h = planet.height(d); return Math.max(...[0, 1, 2, 3].map((k) => Math.abs(planet.height(step(d, k * 1.571, 1)) - h))); };
  /** Open ground: nothing solid, no deep water, not too steep, and no other character in the way. */
  const open = (d: THREE.Vector3, room = 1.7) => planet.colliders.every((c) => gap(d, c.dir) > c.r + 0.8) && all.every((o) => gap(d, o.dir) > room) && !planet.wet(d) && slope(d) < 1.1;
  /** The closest open ground to where it was meant to be. */
  const near = (d: THREE.Vector3, ok = open) => {
    if (ok(d)) return d;
    for (let m = 0.5; m < 14; m += 0.5) for (let k = 0; k < 16; k++) { const n = step(d, (k / 16) * Math.PI * 2, m); if (ok(n)) return n; }
    return d;
  };
  const put = (group: string, char: string, dir: THREE.Vector3, color: number, way: Way = 'walk', high = FLOAT) => { all.push({ char, dir: near(dir), high, way, color, group }); };
  const row = (group: string, text: string, color: number, at: (i: number, n: number) => THREE.Vector3, way: Way = 'walk', high?: (i: number) => number) => [...text].forEach((c, i) => put(group, c, at(i, text.length), color, way, high?.(i)));
  const road = (a: PlaceId, b: PlaceId, metres: number) => p[a].up.clone().applyAxisAngle(vec().crossVectors(p[a].up, p[b].up).normalize(), metres / R);
  const mid = (...ids: PlaceId[]) => ids.reduce((v, id) => v.add(p[id].up), vec()).normalize();

  // the first thing you see
  row('hello', 'Hey!', INK.marigold, (i) => p.home.dir((i - 1.5) * 1.8, -0.1));
  // four that need a jump, on the way to the radio
  row('jump', 'jump', INK.peacock, (i) => road('home', 'radio', 11 + i * 2.3), 'jump', () => 3.3);
  // a countdown to the rocket
  const far = p.arcade.up.angleTo(p.rocket.up) * R;
  row('countdown', '9876543210', INK.red, (i, n) => road('arcade', 'rocket', 7 + ((far - 13) * i) / (n - 1)));
  // over the pill, for whoever has moon gravity
  row('moon', 'SKY', 0xb9a2ff, (i) => p.pill.dir((i - 1) * 3, 5.4), 'moon', (i) => 6 + i * 0.6);
  row('runners', 'go', INK.parrot, (i) => new Loop(planet, LOOPS['go'[i]]).at(20), 'chase');
  row('market', 'chai', INK.marigold, (i) => p.market.dir((i - 1.5) * 1.8, 4.6));
  row('summary', 'TL;DR', INK.cream, (i) => p.summary.dir((i - 2) * 1.8, 3.6));
  row('cinema', 'POV', INK.rani, (i) => p.cinema.dir((i - 1) * 1.9, 2.6));
  row('robot', 'AI?', INK.peacock, (i) => p.robot.dir((i - 1) * 1.9, 3.6));
  ([['^', 0, 3.4], ['v', 0, 6.6], ['<', -1.9, 5], ['>', 1.9, 5]] as const).forEach(([c, x, z]) => put('arcade', c, p.arcade.dir(x, z), INK.parrot));
  put('track', '#', p.track.dir(5.6, 7.4), INK.cream);
  put('track', '%', p.track.dir(-6.4, 7.4), INK.cream);
  put('dog', 'Z', p.dog.dir(-5.6, -5), 0x9fb4ff);
  put('dog', 'z', p.dog.dir(-7.4, -4), 0x9fb4ff);
  put('board', '@', p.board.dir(3.4, 1.6), INK.rani);
  put('helmet', '+', p.helmet.dir(6.4, 3), INK.white);
  row('stars', "*'.`,", 0xffe9a0, (i) => p.telescope.dir(Math.sin(i * 1.05 - 2.1) * 6.4, 3 + Math.cos(i * 1.05 - 2.1) * 3.4));

  // round the lake, and round the pond nobody mentions
  const shore = (centre: THREE.Vector3, turn: number) => { for (let m = 4; m < 12; m += 0.4) { const d = step(centre, turn, m); if (!planet.wet(d)) return step(centre, turn, m + 0.5); } return step(centre, turn, 9); };
  row('lake', '~-_=:()|/', INK.peacock, (i, n) => shore(p.lake.dir(-7, -6), (i / n) * Math.PI * 2));
  row('pond', '{[]}', 0x8ff0e0, (i, n) => shore(mid('track', 'easel', 'board'), ((i + 0.5) / n) * Math.PI * 2));

  // one on top of every hill
  ([['radio', 'helmet', 'market'], ['dog', 'pill', 'telescope'], ['helmet', 'track', 'summary', 'arcade'], ['cinema', 'rocket', 'robot'], ['pill', 'cinema', 'telescope'], ['summary', 'board', 'lake']] as PlaceId[][]).forEach((ids, i) => {
    let top = mid(...ids);
    for (let k = 0; k < 24; k++) { const next = Array.from({ length: 8 }, (_, a) => step(top, a * 0.785, 0.5)).reduce((a, b) => (planet.height(b) > planet.height(a) ? b : a), top); if (next === top) break; top = next; }
    put('hills', 'NEWCQU'[i], top, INK.white);
  });

  // behind the big buildings
  ([['b', 'radio', 0, -7.4], ['d', 'arcade', 0, -7.6], ['f', 'cinema', 0, -8.6], ['k', 'easel', 0, -7.4], ['F', 'radio', -3.4, 1.6], ['M', 'radio', 3.4, 1.6]] as const).forEach(([c, id, x, z]) => put('back', c, p[id].dir(x, z), INK.sand));

  // behind houses, on the side the road cannot see
  const away = (d: THREE.Vector3) => Math.min(99, ...all.map((o) => gap(d, o.dir)));
  const homes = planet.colliders.filter((c) => c.r >= 1.6 && c.r < 2.2 && Object.values(p).every((q) => gap(q.up, c.dir) > 10.5));
  for (const c of 'BGJX"$&\\') {
    const house = homes.reduce<(typeof homes)[number] | null>((a, b) => (!a || away(b.dir) > away(a.dir) ? b : a), null);
    if (!house) { put('houses', c, step(p.home.up, r() * 6.283, 20 + r() * 60), 0xffa477); continue; }
    homes.splice(homes.indexOf(house), 1);
    const round = Array.from({ length: 16 }, (_, k) => step(house.dir, k * 0.3927, house.r + 1.3)).filter((d) => open(d));
    put('houses', c, round.reduce((a, b) => (planet.roadAt(b) > planet.roadAt(a) ? b : a), round[0] ?? house.dir), 0xffa477);
  }

  // the space is where nothing is: the darkest point of the planet
  put('space', ' ', planet.sun.clone().negate(), 0x8d84b8);

  // and the rest wherever the planet is still empty
  const wild = Array.from({ length: 900 }, () => { const y = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s); }).filter((d) => planet.roadAt(d) > 2.6 && open(d));
  for (const c of 'lnqrstwx') if (wild.length) put('wild', c, wild.reduce((a, b) => (away(b) > away(a) ? b : a)), 0xff9fc0); else put('wild', c, step(p.home.up, r() * 6.283, 30), 0xff9fc0);

  return all.sort((a, b) => a.char.charCodeAt(0) - b.char.charCodeAt(0));
}

// ---------------------------------------------------------------- what picking them up means

/** Characters picked up quickly one after another climb a scale. */
export class Chain {
  private left = 0;
  private n = 0;
  tick(dt: number) { this.left -= dt; if (this.left <= 0) this.n = 0; }
  /** How much higher the next note is than the first. */
  next() {
    const five = [0, 2, 4, 7, 9], k = Math.min(this.n++, 14);
    this.left = 2.4;
    return 2 ** ((five[k % 5] + 12 * Math.floor(k / 5)) / 12);
  }
}

export const GREEN = 10, BEAMS = 32, PULL = 64;

/** What to say when the count reaches a number, if anything. */
export function milestone(count: number, char: string, missing: string[]) {
  if (count === ALL.length) return { title: 'All 95 characters', text: 'Look up. They circle the planet now, and they will be there whenever you come back.' };
  if (count === 1) return { title: `You picked up “${char === ' ' ? 'a space' : char}”`, text: 'This planet is written with 95 characters. Each one is hidden on it once.' };
  if (count === GREEN) return { title: 'Ten characters found', text: 'You have unlocked the green screen, the way computers used to look.' };
  if (count === BEAMS) return { title: '32 characters found', text: 'The ones still hidden now send up a beam of light when you are close.' };
  if (count === PULL) return { title: '64 characters found', text: 'They like you now. They fly to you from much further away.' };
  if (count === ALL.length - 1) return missing[0] === ' ' ? { title: 'One left, and it looks like nothing', text: 'Go where the sun never does.' } : { title: 'One left', text: `Only “${missing[0]}” is still out there.` };
  return null;
}

/** Whether something can be touched from where you are: metres along the ground, and metres up or down. */
export const touches = (along: number, up: number, driving: boolean) => along < (driving ? 2.3 : 1.35) && Math.abs(up) < 1.35;

/** Reads the note the last visit left, ignoring anything that is not a character. */
export const tidy = (note: string | null) => new Set([...(note ?? '')].filter((c) => ALL.includes(c)));

// ---------------------------------------------------------------- living in the world

type One = Hidden & {
  id: number; at: THREE.Vector3; home: THREE.Vector3; up: THREE.Vector3; size: number;
  /** Seconds since it was picked up, or -1. */
  gone: number;
};
type Runner = { one: One; loop: Loop; m: number; way: 1 | -1; pace: number };

/** The circle they fly in once all are found: radius, tilt from home, and size. */
const BELT = { r: 60, tilt: 0.61, size: 1.9 };

export class Letters implements Extra {
  private host: Host;
  private list: One[];
  private bag: Set<string>;
  private runners: Runner[];
  private chain = new Chain();
  private data = new Float32Array(ALL.length * 8);
  private map: THREE.DataTexture;
  private paint: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;
  private axis = new THREE.Vector3();
  /** Seconds since the last one was found, or -1 while some are missing. */
  private flying = -1;
  private from = new THREE.Vector3();
  private belt: THREE.Vector3[] = [];
  private turn = 0;
  private changed = true;

  constructor(host: Host) {
    this.host = host;
    let note: string | null = null;
    try { note = localStorage.getItem(SAVED); } catch { /* nothing kept */ }
    this.bag = tidy(note);
    this.list = hide(host.planet).map((h, id) => {
      const home = h.dir.clone().multiplyScalar(host.planet.floor(h.dir) + h.high);
      return { ...h, id, home, at: home.clone(), up: h.dir.clone(), size: this.bag.has(h.char) ? 0 : 1, gone: -1 };
    });
    this.runners = this.list.filter((o) => o.way === 'chase').map((one) => ({ one, loop: new Loop(host.planet, LOOPS[one.char]), m: 20, way: 1, pace: 2.4 }));

    this.map = new THREE.DataTexture(this.data, ALL.length, 2, THREE.RGBAFormat, THREE.FloatType);
    this.paint = paint({ double: true });
    this.paint.vertexShader = vertex;
    Object.assign(this.paint.uniforms, { tWhere: { value: this.map }, uMove: { value: host.calm ? 0 : 1 }, uBeam: { value: this.bag.size >= BEAMS ? 1 : 0 } });
    this.mesh = new THREE.Mesh(solids(this.list.map((o) => o.color)), this.paint);
    this.mesh.frustumCulled = false;
    host.scene.add(this.mesh);

    // from home the finished circle stands across the sky like a rainbow, the right way up
    const home = host.planet.places.home, s = Math.sin(BELT.tilt), c = Math.cos(BELT.tilt);
    this.axis.copy(home.up).multiplyScalar(s).addScaledVector(home.front, c).normalize();
    const start = home.up.clone().multiplyScalar(c).addScaledVector(home.front, -s).normalize();
    this.belt = this.list.map((_, i) => start.clone().applyAxisAngle(this.axis, -(i / ALL.length) * Math.PI * 2).multiplyScalar(BELT.r));
    if (this.found === ALL.length) this.flying = 99;

    ui.set({ found: this.found });
    this.write();
  }

  get found() { return this.bag.size; }
  has(char: string) { return this.bag.has(char); }
  /** The green screen, earned with the first ten. */
  get unlocked() { return this.bag.size >= GREEN; }
  /** All 95. */
  get complete() { return this.bag.size === ALL.length; }

  update(dt: number, t: number, _beat: number) {
    this.chain.tick(dt);
    const { host } = this, me = host.up(), playing = host.playing();
    // the finished circle is part of the world, not of the title page
    this.mesh.visible = this.flying < 0 || ui.get().phase === 'play';
    if (this.flying >= 0) this.fly(dt);
    else if (playing) { this.run(dt, me); this.reach(dt, me); }
    for (const o of this.list) if (o.gone >= 0 && this.flying < 0) {
      o.gone += dt / (host.calm ? 0.12 : 0.4);
      o.size = o.gone >= 1 ? 0 : (1 + Math.sin(Math.min(1, o.gone * 1.6) * Math.PI) * 0.7) * (1 - o.gone * o.gone);
      o.at.addScaledVector(o.up, dt * 3.2);
      if (o.gone >= 1) o.gone = -1;
      this.changed = true;
    }
    if (this.changed) this.write();
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.paint.dispose();
    this.map.dispose();
  }

  /** The two that run: slower than the rickshaw, faster than you. */
  private run(dt: number, me: THREE.Vector3) {
    for (const r of this.runners) {
      const o = r.one;
      if (this.bag.has(o.char)) continue;
      const far = me.angleTo(o.up) * R, scared = far < 15;
      if (scared && far > 2.5) {
        const ahead = r.loop.at(r.m + 1).angleTo(me), behind = r.loop.at(r.m - 1).angleTo(me);
        r.way = ahead >= behind ? 1 : -1;
      }
      r.pace += ((scared ? 11.2 : 2.4) - r.pace) * Math.min(1, dt * 4);
      r.m += r.way * r.pace * dt;
      r.loop.at(r.m, o.up);
      o.at.copy(o.up).multiplyScalar(this.host.planet.floor(o.up) + o.high);
      if (far < 60) this.changed = true;
    }
  }

  private reach(dt: number, me: THREE.Vector3) {
    const { host } = this, driving = host.driving();
    const chest = host.planet.floor(me) + host.high() + 1;
    const wide = this.bag.size >= PULL ? 7 : 2.8, limit = Math.cos((wide + 3) / R);
    for (const o of this.list) {
      if (this.bag.has(o.char) || me.dot(o.up) < limit) { this.settle(o, dt); continue; }
      const along = me.angleTo(o.at) * R, up = o.at.length() - chest;
      if (touches(along, up, driving)) { this.pick(o); if (this.flying >= 0) return; continue; }
      // very near, it leans towards you
      if (o.way !== 'chase' && along < wide && Math.abs(up) < 1.8) {
        const pull = (1 - along / wide) * (this.bag.size >= PULL ? 9 : 5) + 0.6;
        const high = o.at.length();
        o.at.addScaledVector(me.clone().multiplyScalar(high).sub(o.at).normalize(), Math.min(along, pull * dt)).setLength(high);
        o.up.copy(o.at).normalize();
        this.changed = true;
      } else this.settle(o, dt);
    }
  }

  /** Drifts back to where it belongs if you walk off. */
  private settle(o: One, dt: number) {
    if (o.way === 'chase' || o.gone >= 0 || o.at.distanceToSquared(o.home) < 1e-4) return;
    o.at.lerp(o.home, Math.min(1, dt * 2));
    o.up.copy(o.at).normalize();
    this.changed = true;
  }

  private pick(o: One) {
    const { host } = this;
    this.bag.add(o.char);
    o.gone = 0;
    host.fx('pick', this.chain.next());
    host.burst(o.at, 12, [o.color, INK.cream, INK.marigold], 4.5, 7, 0.16);
    try { localStorage.setItem(SAVED, [...this.bag].join('')); } catch { /* it still counts for this visit */ }
    ui.set({ found: this.found });
    const news = milestone(this.found, o.char, this.list.filter((q) => !this.bag.has(q.char)).map((q) => q.char));
    if (news) { host.toast(news.title, news.text); if (this.found > 1) host.fx('win'); }
    this.paint.uniforms.uBeam.value = this.found >= BEAMS && !this.complete ? 1 : 0;
    if (this.complete) {
      this.flying = 0;
      this.from.copy(host.spot(host.up(), 2));
      host.burst(this.from, 60, [INK.marigold, INK.rani, INK.peacock, INK.parrot, INK.cream], 11);
    }
  }

  /** All of them rise from where you stand and settle into a circle round the planet. */
  private fly(dt: number) {
    const { calm } = this.host;
    if (this.flying < 90) {
      this.flying += dt;
      let done = true;
      const lift = new THREE.Vector3().copy(this.from).normalize();
      this.list.forEach((o, i) => {
        const k = calm ? 1 : THREE.MathUtils.clamp((this.flying - i * 0.035) / 3.2, 0, 1), e = k * k * (3 - 2 * k);
        if (k < 1) done = false;
        // round the planet, never through it
        const goal = this.belt[i], way = lift.clone().lerp(goal.clone().normalize(), e);
        if (way.lengthSq() < 0.02) way.addScaledVector(this.axis, 0.3);
        o.at.copy(way.normalize()).multiplyScalar(THREE.MathUtils.lerp(this.from.length(), BELT.r, Math.min(1, e * 1.7)));
        o.up.copy(lift).lerp(this.axis, e).normalize();
        o.size = k <= 0 ? 0 : 0.5 + (BELT.size - 0.5) * e;
      });
      this.changed = true;
      if (done) this.flying = 99;
    }
    if (this.flying > 90 && this.list[0].size !== BELT.size) {
      this.list.forEach((o, i) => { o.at.copy(this.belt[i]); o.up.copy(this.axis); o.size = BELT.size; });
      this.changed = true;
    }
    if (!calm && this.flying > 90) { this.turn += dt * 0.02; this.mesh.quaternion.setFromAxisAngle(this.axis, this.turn); }
  }

  /** Copies where everything is into the table the drawing reads. */
  private write() {
    for (const o of this.list) {
      const a = o.id * 4, b = a + ALL.length * 4;
      this.data[a] = o.at.x; this.data[a + 1] = o.at.y; this.data[a + 2] = o.at.z; this.data[a + 3] = o.size;
      this.data[b] = o.up.x; this.data[b + 1] = o.up.y; this.data[b + 2] = o.up.z; this.data[b + 3] = o.id * 2.4;
    }
    this.map.needsUpdate = true;
    this.changed = false;
  }
}
