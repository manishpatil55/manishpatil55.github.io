import * as THREE from 'three';
import type { Extra, Host, Thing } from './extra';
import { INK, Kit, paint } from './kit';
import { R, stand, type PlaceId, type Planet } from './planet';
import { ui } from './store';

/**
 * The chai run: five cups, five doors, one clock.
 *
 * The time on the clock comes from the length of the route. It is a little less than a perfect runner needs,
 * so feet nearly make it, and a rickshaw makes it with time to spare.
 */
export const CUPS = 5;
/** How close to a door counts as there. */
export const REACH = 4.5;
/** Metres a second on foot. */
export const RUN = 8.6;
/** The share of a perfect runner's time that goes on the clock. */
export const SHARE = 0.98;
/** Cups ride on the rickshaw's engine, which keeps them warm this many seconds longer each. */
export const WARM = 1;
/** The shortest and longest way to the next door. Much further and the light would hide behind the planet. */
const LEG: [number, number] = [36, 60];
const SELLER: [number, number] = [3.2, 0.6];
const SAVED = 'side-quests-chai';

const DOORS: Partial<Record<PlaceId, string>> = {
  home: 'the front door', radio: 'the radio', helmet: 'the builders', dog: 'the kennel', track: 'the race track', pill: 'the pill', arcade: 'the arcade', easel: 'the easel',
  cinema: 'the cinema', summary: 'the paper tower', telescope: 'the telescope', rocket: 'the rocket pad', board: 'the notice board', robot: 'the robot', lake: 'the lake',
};
const THANKS = ['Still hot. Thank you!', 'Exactly the right colour.', 'You are a good person.', 'Two sugars. How did you know?'];

const V = () => new THREE.Vector3();
export type Door = { to: string; dir: THREE.Vector3 };
export const metres = (a: THREE.Vector3, b: THREE.Vector3) => a.angleTo(b) * R;

/** Where you could stand near a place: dry, and with nothing solid in the way. */
export function clear(planet: Planet, d: THREE.Vector3, room: number) {
  return !planet.wet(d) && planet.colliders.every((c) => metres(c.dir, d) > c.r + room);
}
function open(planet: Planet, id: PlaceId, spots: [number, number][], room: number) {
  const p = planet.places[id];
  for (const [x, z] of spots) { const d = p.dir(x, z); if (clear(planet, d, room)) return d; }
  return p.dir(...spots[0]);
}
export function doors(planet: Planet): Door[] {
  return (Object.keys(DOORS) as PlaceId[]).map((id) => ({ to: DOORS[id]!, dir: open(planet, id, [[0, 4.6], [0, 5.6], [2, 5], [-2, 5], [3.4, 4.4], [-3.4, 4.4], [0, 7]], 1.4) }));
}

/** Five different doors, each a fair way from the last. */
export function route(all: Door[], from: THREE.Vector3, chance: () => number): Door[] {
  const left = [...all], out: Door[] = [];
  let at = from;
  while (out.length < CUPS) {
    const fair = left.filter((d) => { const m = metres(at, d.dir); return m > LEG[0] && m < LEG[1]; });
    const mid = (LEG[0] + LEG[1]) / 2;
    const next = fair.length ? fair[Math.floor(chance() * fair.length)] : [...left].sort((a, b) => Math.abs(metres(at, a.dir) - mid) - Math.abs(metres(at, b.dir) - mid))[0];
    left.splice(left.indexOf(next), 1);
    out.push(next);
    at = next.dir;
  }
  return out;
}

/** The seconds on the clock at the start, and what each cup handed over adds. */
export function clock(way: Door[], from: THREE.Vector3) {
  let far = 0, at = from;
  for (const d of way) { far += metres(at, d.dir); at = d.dir; }
  const all = (far / RUN) * SHARE, more = Math.round(all / 8);
  return { start: Math.round(all) - more * (CUPS - 1), more, far };
}

/** Which way to turn, in degrees clockwise. */
export function bearing(up: THREE.Vector3, face: THREE.Vector3, to: THREE.Vector3) {
  const flat = V().copy(to).addScaledVector(up, -to.dot(up)), right = V().crossVectors(face, up);
  return THREE.MathUtils.radToDeg(Math.atan2(flat.dot(right), flat.dot(face)));
}

/** What the seller needs from the world to have the rickshaw brought round. */
export type Ride = { at: () => THREE.Vector3; bring: (to: THREE.Vector3, face: THREE.Vector3) => void };

export class ChaiRun implements Extra {
  readonly things: Thing[];
  private host: Host;
  private ride: Ride | null;
  private stall: THREE.Vector3;
  private parking: THREE.Vector3;
  private all: Door[];
  private group = new THREE.Group();
  private beam: THREE.Mesh;
  private ring: THREE.Mesh;
  private cups: THREE.InstancedMesh;
  private hot = paint({ double: true });
  private way: Door[] | null = null;
  private done = 0;
  private left = 0;
  private full = 1;
  private more = 0;
  /** The clock waits until you set off. */
  private wait = 0;
  private spent = 0;
  private drove = false;
  private was = V();
  private told = 0;
  private puff = 0;

  constructor(host: Host, ride: Ride | null = null) {
    this.host = host;
    this.ride = ride;
    const planet = host.planet, m = planet.places.market;
    this.stall = m.dir(...SELLER);
    planet.block(m, SELLER[0], SELLER[1], 0.45);
    planet.block(m, SELLER[0] + 1.15, SELLER[1] - 0.1, 0.6);
    this.parking = open(planet, 'market', [[4, 4], [3, 4.4], [5, 4], [2, 4.6], [4, 5.4], [0, 5]], 1.3);
    this.all = doors(planet);

    const seller = this.seller();
    seller.applyMatrix4(planet.at(m, SELLER[0], SELLER[1], 0.15));
    this.group.add(seller);

    const b = new Kit();
    // it starts below the ground, so it can slide upward without showing its end
    for (let i = 0; i < 17; i++) b.cyl(0.42 + i * 0.05, 0.42 + i * 0.05, 6.05, i % 2 ? INK.marigold : INK.cream, { y: i * 6 - 12, glow: 1 }, 6);
    this.beam = b.mesh();
    this.ring = new Kit().ring(REACH - 0.3, 0.13, INK.marigold, { rx: Math.PI / 2, y: 0.3, glow: 1 }).ring(REACH - 1.3, 0.07, INK.cream, { rx: Math.PI / 2, y: 0.24, glow: 1 }).mesh();
    this.cups = new THREE.InstancedMesh(new Kit().cyl(0.17, 0.11, 0.27, 0xd97a3a, { glow: 0.5 }, 7).cyl(0.14, 0.14, 0.03, 0xffd9a0, { y: 0.27, glow: 1 }, 7).geometry(), this.hot, CUPS);
    for (const o of [this.beam, this.ring, this.cups]) { o.visible = false; o.matrixAutoUpdate = false; o.frustumCulled = false; this.group.add(o); }
    host.scene.add(this.group);

    this.things = [{
      dir: () => this.stall, r: 2.3, high: 3, act: () => (this.way ? this.stop() : this.start()),
      label: () => (this.way ? 'Give the cups back' : 'Do a chai run'),
    }];
  }

  /** Someone with a moustache, an apron and a very big kettle. */
  private seller() {
    const k = new Kit();
    k.block(0.22, 0.6, 0.26, 0xf4ead6, { x: 0.17 }).block(0.22, 0.6, 0.26, 0xf4ead6, { x: -0.17 }).cyl(0.32, 0.4, 0.74, INK.peacock, { y: 0.56 }, 7).box(0.52, 0.72, 0.1, INK.cream, { y: 0.86, z: 0.35 });
    k.box(0.56, 0.5, 0.5, 0xa8693f, { y: 1.6 }).box(0.62, 0.2, 0.56, INK.red, { y: 1.9 }).ball(0.2, INK.red, { x: 0.26, y: 1.98, z: -0.12 }, 1).box(0.36, 0.09, 0.06, 0x1f1420, { y: 1.52, z: 0.27 });
    for (const x of [0.13, -0.13]) k.box(0.08, 0.1, 0.03, 0x1a1024, { x, y: 1.69, z: 0.26 });
    k.box(0.17, 0.2, 0.56, INK.peacock, { x: -0.4, y: 1.18, z: 0.26, rx: -0.25 }).box(0.17, 0.2, 0.56, INK.peacock, { x: 0.4, y: 1.18, z: 0.26, rx: -0.25 });
    // a tray with five cups on it
    k.cyl(0.52, 0.5, 0.06, 0xc8c2d8, { y: 1.24, z: 0.72 }, 12);
    for (let i = 0; i < 5; i++) k.cyl(0.1, 0.07, 0.2, 0xd97a3a, { x: Math.cos(i * 1.257) * 0.3, y: 1.3, z: 0.72 + Math.sin(i * 1.257) * 0.3, glow: 0.4 }, 6);
    // the stove and the kettle
    k.block(0.8, 0.8, 0.8, 0x9a5a34, { x: 1.15, z: -0.1 }).block(0.5, 0.2, 0.06, 0xff7a2a, { x: 1.15, y: 0.25, z: 0.31, glow: 1 }).ball(0.36, 0xc8c2d8, { x: 1.15, y: 1.12, z: -0.1 }, 1).cyl(0.06, 0.09, 0.4, 0xc8c2d8, { x: 1.45, y: 1.1, z: -0.1, rz: -0.8 }, 6).ring(0.26, 0.04, 0x43336b, { x: 1.15, y: 1.36, z: -0.1 }, Math.PI);
    return k.mesh();
  }

  private at = () => this.host.spot(this.stall, 2.7);

  private start() {
    const h = this.host;
    this.way = route(this.all, this.stall, Math.random);
    const c = clock(this.way, this.stall);
    this.left = this.full = c.start;
    this.more = c.more;
    this.done = this.spent = 0;
    this.wait = 9;
    this.drove = false;
    this.was.copy(h.up());
    this.aim();
    const far = this.ride && metres(this.ride.at(), this.stall) > 9;
    if (far) this.ride!.bring(this.parking, this.toward(this.parking, this.way[0].dir));
    h.fx('honk');
    h.say('Chai seller', far ? 'Five cups, five doors. Follow the light. I had your rickshaw brought round.' : 'Five cups, five doors. Follow the light, before they go cold.', this.at);
    this.show();
  }

  private toward(from: THREE.Vector3, to: THREE.Vector3) { return V().copy(to).addScaledVector(from, -to.dot(from)).normalize(); }

  /** Puts the light over the next door. */
  private aim() {
    const d = this.way![this.done].dir;
    const f = this.toward(d, this.host.planet.sun);
    stand(d, f, R + this.host.planet.height(d), this.ring.matrix);
    this.ring.matrixWorldNeedsUpdate = true;
    this.beam.visible = this.ring.visible = this.cups.visible = true;
  }

  private end() {
    this.way = null;
    this.beam.visible = this.ring.visible = this.cups.visible = false;
    ui.set({ run: null });
  }

  private stop(why = 'No hurry. The kettle is always on.') {
    this.end();
    this.host.fx('no');
    this.host.say('Chai seller', why, this.at);
  }

  private deliver() {
    const h = this.host, d = this.way![this.done].dir;
    this.done++;
    h.burst(h.spot(d, 1.6), 26, [INK.marigold, INK.cream, 0xd97a3a], 6);
    if (this.done === CUPS) return this.win();
    const more = this.more + (h.driving() ? WARM : 0);
    this.left += more;
    this.full = Math.max(this.full, this.left);
    h.fx('pick');
    h.say(`${more} more seconds`, THANKS[(this.done - 1) % THANKS.length], () => h.spot(d, 3.2));
    this.aim();
    this.show();
  }

  private win() {
    const spare = Math.round(this.left * 10) / 10, best = this.best();
    this.end();
    this.host.fx('win');
    const better = best === null || spare > best;
    if (better) { try { localStorage.setItem(SAVED, String(spare)); } catch { /* storage can be switched off */ } }
    const time = `${spare.toFixed(1)} seconds to spare`;
    this.host.toast(spare < 2 ? 'Five hot cups, only just' : 'Five hot cups', best === null ? `With ${time}. The chai seller would like to hire you.` : better ? `With ${time}. That beats your ${best.toFixed(1)}.` : `With ${time}. Your best is ${best.toFixed(1)}.`);
  }

  private lose() {
    const done = this.done, near = metres(this.host.up(), this.way![done].dir);
    this.end();
    this.host.fx('no');
    const tip = this.drove ? 'The seller has more cups.' : 'The rickshaw is a lot faster.';
    if (done === CUPS - 1 && near < 25) this.host.toast('So close', `The last cup went cold ${Math.max(1, Math.round(near - REACH))} metres from the door. ${tip}`);
    else this.host.toast('The chai went cold', `${done === 1 ? 'One cup' : done ? `${['', '', 'Two', 'Three', 'Four'][done]} cups` : 'None'} got there hot. ${tip}`);
  }

  private best() {
    try { const n = parseFloat(localStorage.getItem(SAVED) ?? ''); return Number.isFinite(n) ? n : null; } catch { return null; }
  }

  /** Tells the page, and only when something it shows has changed. */
  private show() {
    const h = this.host, d = this.way![this.done], old = ui.get().run;
    const run = {
      left: this.left < 10 ? Math.max(0, Math.round(this.left * 10) / 10) : Math.round(this.left), done: this.done, of: CUPS, to: d.to,
      metres: Math.round(metres(h.up(), d.dir)), turn: Math.round(bearing(h.up(), h.face(), d.dir) / 15) * 15,
    };
    if (!old || (Object.keys(run) as (keyof typeof run)[]).some((k) => old[k] !== run[k])) ui.set({ run });
  }

  update(dt: number, t: number) {
    const h = this.host, me = h.up();
    if (!h.calm && t > this.puff && me.dot(this.stall) > 0.86) {
      this.puff = t + 0.5;
      h.burst(h.spot(h.planet.places.market.dir(SELLER[0] + 1.55, SELLER[1]), 1.6), 1, [0xf4f0ff], 0.7, -1, 0.16);
    }
    if (!this.way || !h.playing()) return;

    // the notice board can send you anywhere at once, which would be cheating
    const step = metres(this.was, me);
    this.was.copy(me);
    if (step > 4.5) return this.stop('You took a short cut. Shortcuts make the chai cold.');

    if (h.driving()) this.drove = true;
    if (this.wait > 0) {
      this.wait -= dt;
      if (h.driving() || metres(me, this.stall) > 4) this.wait = 0;
    } else {
      const was = this.left;
      this.left -= dt;
      this.spent += dt;
      if (this.left < 5 && Math.ceil(was) !== Math.ceil(this.left)) h.fx('click');
    }
    const door = this.way[this.done].dir, near = metres(me, door);
    if (near < REACH) this.deliver();
    else if (this.left <= 0) this.lose();
    if (!this.way) return;

    // the light: thinner as you get close, so it never fills the view
    const d = this.way[this.done].dir, wide = THREE.MathUtils.clamp(metres(me, d) / 26, 0.3, 1);
    this.beam.matrix.copy(this.ring.matrix).multiply(M.makeScale(wide, 1, wide)).multiply(M.makeTranslation(0, h.calm ? 0 : (t * 9) % 12, 0));
    this.beam.matrixWorldNeedsUpdate = true;
    this.tray(me, t);
    if (t > this.told) { this.told = t + 0.2; this.show(); }
  }

  /** The cups still to deliver float above you, and turn blue as they cool. */
  private tray(me: THREE.Vector3, t: number) {
    const h = this.host, n = CUPS - this.done, high = h.driving() ? 3.05 : 2.55;
    const base = stand(me, h.face(), h.spot(me, high).length(), B), cold = 1 - THREE.MathUtils.clamp(this.left / this.full, 0, 1);
    for (let i = 0; i < n; i++) this.cups.setMatrixAt(i, M.makeTranslation((i - (n - 1) / 2) * 0.46, h.calm ? 0 : Math.sin(t * 4 + i) * 0.05, 0).premultiply(base));
    this.cups.count = n;
    this.cups.instanceMatrix.needsUpdate = true;
    (this.hot.uniforms.uTint.value as THREE.Color).setRGB(1 - cold * 0.55, 1 - cold * 0.2, 1 + cold * 0.5);
  }

  dispose() {
    if (this.way) this.end();
    this.group.removeFromParent();
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.cups.dispose();
    this.hot.dispose();
  }
}
const M = new THREE.Matrix4();
const B = new THREE.Matrix4();
