import * as THREE from 'three';
import { Hero } from './actors';
import { Ambience, nearness } from './ambience';
import { Band } from './band';
import { ChaiRun } from './chai';
import { School } from './driver';
import type { Extra, Host, Thing } from './extra';
import type { Seen } from './feelings';
import { board, hex, INK, light, picture } from './kit';
import { Letters } from './letters';
import { Parrot } from './parrot';
import { idleCover, Props } from './places';
import { Life } from './life';
import { photo } from './photo';
import { Planet, R, smooth, stand, type Place } from './planet';
import { PAGES, quest, QUESTS, type QuestId } from './quests';
import { Screen, SIZE_NAMES, type Look } from './screen';
import { ui } from './store';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const PARTS = 160;
const SAVED = { done: 'side-quests-done', painting: 'side-quests-painting', stars: 'side-quests-stars', letters: 'side-quests-letters', tint: 'side-quests-tint' };
const recall = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, v: string) => { try { localStorage.setItem(key, v); } catch { /* storage can be switched off */ } };

/** Where each quest waits, in metres to the side, up and to the front of its place. The marks float here. */
const SPOTS: Record<QuestId, [number, number, number]> = {
  computers: [-5.1, 3.4, -0.8], dog: [0, 2.6, -1], helmet: [-2.2, 3.7, 0.6], track: [0, 3.4, -0.6], summary: [0, 11, -3], arcade: [0, 8.2, -4], easel: [0, 6.4, -3.4], robot: [0, 5.4, -2.4],
  cinema: [0, 11.2, -5.4], board: [0, 6, -3], telescope: [1.6, 5, -2.2], radio: [0, 7, -4], pill: [0, 5, -3.2], rocket: [5.8, 3.4, 2.4], parrot: [0, 6.4, -1.4], boat: [-3.2, 4.4, -2.6],
};

/** A unit vector on the sphere plus the way it is heading. */
class Walker {
  up = V(0, 1, 0);
  face = V(0, 0, 1);
  private axis = V();
  private q = new THREE.Quaternion();
  /** Moves along a tangent and carries the given headings around the curve with it. */
  go(along: THREE.Vector3, dist: number, ...carry: THREE.Vector3[]) {
    this.axis.crossVectors(this.up, along).normalize();
    if (!this.axis.lengthSq()) return;
    this.q.setFromAxisAngle(this.axis, dist / R);
    this.up.applyQuaternion(this.q).normalize();
    [this.face, ...carry].forEach((v) => v.applyQuaternion(this.q));
  }
  tidy(v: THREE.Vector3) { v.addScaledVector(this.up, -v.dot(this.up)).normalize(); }
  turn(toward: THREE.Vector3, k: number) {
    const a = Math.atan2(V().crossVectors(this.face, toward).dot(this.up), this.face.dot(toward));
    this.face.applyAxisAngle(this.up, a * Math.min(1, k));
    this.tidy(this.face);
    return a;
  }
}

export class World {
  readonly screen: Screen;
  readonly band = new Band();
  readonly planet = new Planet();
  readonly props: Props;
  readonly me = new Walker();
  private hero = new Hero();
  private car = new Walker();
  private dog = new Walker();
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(52, 1, 0.3, 500);
  private camF = V(0, 0, 1);
  private camPos = V(0, 0, 130);
  private camLook = V();
  private pitch = 0.36;
  private vel = V();
  private alt = 0;
  private vy = 0;
  private carSpeed = 0;
  private steer = 0;
  private hands = 0;
  private keys = new Set<string>();
  private stick = new THREE.Vector2();
  private goal: THREE.Vector3 | null = null;
  private goalAge = 0;
  private things: Thing[] = [];
  private host: Host;
  private air = new Ambience(() => (this.band.on ? this.band.audio() : null));
  /** The hidden characters, and which ones have been found. */
  readonly letters: Letters;
  /** Everything that lives here beside the quests. */
  private extras: Extra[] = [];
  private near: Thing | null = null;
  private marks = new Map<QuestId, THREE.Object3D>();
  private ring = new THREE.Group();
  private spin!: THREE.Mesh;
  private parts = Array.from({ length: PARTS }, () => ({ p: V(), v: V(), life: 0, full: 1, size: 0, g: 0 }));
  private partAt = 0;
  private t = 0;
  private last = 0;
  private raf = 0;
  private swoop = -1;
  private fade = { from: 0, to: 0, t: 1, len: 0.3, then: null as null | (() => void) };
  private w = 1;
  private h = 1;
  private carrying = false;
  private dogFree = false;
  private tower = 10;
  private moonLeft = 0;
  private scanning = 0;
  private boost: { y: number; v: number; fuel: number; state: 'fall' | 'landed' | 'crashed'; burn: number; wait: number } | null = null;
  private stepped = 0;
  private video: HTMLVideoElement | null = null;
  private closeCamera: (() => void) | null = null;
  /** Goes up whenever the camera is asked for or shut, so a late answer knows it is late. */
  private shoot = 0;
  private faces: Seen[] = [];
  /** The cars at the circuit, and whether anyone has let them start. */
  private school!: School;
  private racing = false;
  /** What the pit wall has said so far: 1 after the first crash, 2 after the first clean lap. */
  private told = 0;
  /** The parrot at the tea stall. */
  readonly bird = new Parrot();
  /** The name written in the stars, or ''. */
  starName = '';
  private asked = 0;
  private stops: (() => void)[] = [];
  private gone = false;
  /** Sharpness steps already given up on a slow device. They are never taken back. */
  private eased = 0;
  private pace = { frames: 0, time: 0, slow: 0 };
  private art = '';
  private calm: boolean;
  private snake = { x: 6, y: 4, trail: [] as number[], next: 0 };
  private film = 0;
  /** Page elements pinned to points in the world. */
  tagAction: HTMLElement | null = null;
  tagSay: HTMLElement | null = null;
  private sayAt: (() => THREE.Vector3) | null = null;
  private sayLeft = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.screen = new Screen(canvas);
    this.props = new Props(this.planet);
    this.scene.add(this.planet.group, this.props.group, this.hero.root, this.ring);
    this.name();
    this.spawn();
    this.rules();
    QUESTS.forEach((q) => this.mark(q.id));
    this.school = new School(this.props.circuit);
    this.props.race(this.school, 0);
    const art = recall(SAVED.painting);
    if (art) this.hangPainting(art);
    this.starName = (recall(SAVED.stars) ?? '').slice(0, 14);
    if (this.starName) this.props.stars(this.starName);
    const size = Number(recall(SAVED.letters) ?? NaN);
    if (size >= 0 && size < SIZE_NAMES.length) this.screen.size = Math.round(size);
    this.resume();
    this.host = {
      planet: this.planet, scene: this.scene, calm: this.calm,
      up: () => this.me.up, face: () => this.me.face, high: () => this.alt,
      driving: () => ui.get().driving,
      playing: () => { const s = ui.get(); return s.phase === 'play' && !s.panel && !this.boost; },
      spot: (d, high) => this.spot(d, high),
      burst: (...a) => this.burst(...a),
      fx: (...a) => this.band.fx(...a),
      say: (who, text, at) => this.say(who, text, at),
      toast: (title, text) => ui.set({ toast: { title, text, n: Date.now() } }),
    };
    this.letters = new Letters(this.host);
    this.screen.tint = this.letters.unlocked ? Number(recall(SAVED.tint)) % 3 || 0 : 0;
    this.extras = [
      this.letters,
      new Life(this.host),
      new ChaiRun(this.host, { at: () => this.car.up, bring: (to, face) => { if (ui.get().driving) return; this.car.up.copy(to); this.car.face.copy(face); this.car.tidy(this.car.face); } }),
    ];
    this.extras.forEach((e) => this.things.push(...(e.things ?? [])));
    this.arcadeScreen(0);
    this.cinemaScreen(0);

    let { done, resume } = ui.get();
    this.stops.push(ui.watch(() => {
      const s = ui.get();
      if (this.gone || (s.done === done && s.resume === resume)) return;
      ({ done, resume } = s);
      keep(SAVED.done, JSON.stringify({ done, resume }));
    }));
    const away = () => {
      this.release();
      if (!ui.get().sound || ui.get().phase !== 'play') return;
      if (document.hidden) this.band.stop(); else this.band.start().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', away);
    this.stops.push(() => document.removeEventListener('visibilitychange', away));
  }

  /** Puts the planet back the way the last visit left it. */
  private resume() {
    let done: QuestId[] = [], resume = false;
    try {
      const saved = JSON.parse(recall(SAVED.done) ?? '{}') as { done?: unknown; resume?: unknown };
      if (Array.isArray(saved.done)) done = QUESTS.map((q) => q.id).filter((id) => (saved.done as unknown[]).includes(id));
      resume = saved.resume === true;
    } catch { /* a damaged note counts as none */ }
    ui.set({ done, resume });
    done.forEach((id) => { this.band.has.add(quest(id).adds); this.unmark(id); });
    if (done.includes('helmet')) { this.props.helmets.pop()?.removeFromParent(); this.props.worker.helmet.visible = true; }
    if (done.includes('dog')) {
      this.dogFree = true;
      this.dog.up.copy(this.planet.places.home.dir(1.8, 4.4));
      this.dog.face.copy(this.me.face);
      this.dog.tidy(this.dog.face);
    }
    if (done.includes('parrot')) PAGES.forEach((p) => this.bird.read(p.text));
    if (done.includes('summary')) { this.tower = 1; this.props.pages.forEach((g) => { g.visible = false; }); this.props.summary.visible = true; }
  }

  /** Forgets everything this browser kept, and begins again. */
  startOver() {
    this.gone = true;
    try { Object.keys(localStorage).filter((k) => k.startsWith('side-quests-')).forEach((k) => localStorage.removeItem(k)); } catch { /* nothing was kept */ }
    location.reload();
  }

  // ---------------------------------------------------------------- setting up

  /** The name circles the planet as a ring of letters. */
  private name() {
    const words = board(2048, 128, (c, w, h) => {
      c.font = `900 ${h * 0.98}px "Anek Latin Variable", sans-serif`;
      try { (c as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = 'expanded'; } catch { /* narrower letters are fine */ }
      c.textBaseline = 'middle';
      c.textAlign = 'center';
      ['Manish Kakulde', 'Manish Kakulde'].forEach((t, i) => { c.fillStyle = i ? hex(INK.rani) : hex(INK.marigold); c.fillText(t, w * (0.25 + i * 0.5), h * 0.56, w * 0.44); });
    });
    const g = new THREE.CylinderGeometry(48, 48, 15, 72, 1, true);
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4));
    const flat = picture(1, 1, words.map, 1);
    (flat.material as THREE.ShaderMaterial).side = THREE.FrontSide;
    const ring = new THREE.Mesh(g, flat.material);
    this.spin = ring;
    this.ring.add(ring);
  }

  private spawn() {
    const h = this.planet.places.home;
    this.me.up.copy(h.dir(0, 3.4));
    this.me.face.copy(h.front).negate();
    this.me.tidy(this.me.face);
    this.camF.copy(this.me.face);
    this.car.up.copy(h.dir(5, 1.4));
    this.car.face.copy(h.front).applyAxisAngle(h.up, -0.5);
    this.car.tidy(this.car.face);
    const d = this.planet.places.dog;
    this.dog.up.copy(d.dir(0, -1));
    this.dog.face.copy(d.front);
    this.dog.tidy(this.dog.face);
  }

  /** Everything you can do, and where. */
  private rules() {
    const p = this.planet.places;
    const fixed = (place: Place, x: number, z: number) => { const d = place.dir(x, z); return () => d; };
    const add = (dir: () => THREE.Vector3, r: number, high: number, label: () => string | null, act: () => void) => this.things.push({ dir, r, high, label, act });
    const open = (panel: 'resume' | 'snake' | 'easel' | 'robot' | 'cinema' | 'board' | 'radio' | 'stars' | 'parrot' | 'boat') => { this.keys.clear(); ui.set({ panel, card: null }); this.band.fx('click'); };

    add(fixed(p.home, 0, -3), 3.2, 3.6, () => 'Read the résumé', () => open('resume'));
    ([['mac', -5.1, -0.8, 'Start the Mac'], ['windows', -4.2, -3.6, 'Start Windows'], ['linux', -5.4, 2.1, 'Start Linux']] as const).forEach(([look, x, z, label]) => add(fixed(p.home, x, z), 2.1, 2.7, () => (this.screen.look === look ? null : label), () => this.setLook(look)));
    add(() => this.car.up, 2.7, 2.7, () => (ui.get().driving ? null : 'Drive the rickshaw'), () => this.drive(true));

    add(() => this.dog.up, 1.9, 1.5, () => 'Pet the dog', () => {
      this.props.dog.joy = 1.4;
      this.band.fx('bark');
      this.burst(this.spot(this.dog.up, 1), 10, [INK.rani, 0xff9fc0], 3);
      if (!this.dogFree) { this.dogFree = true; this.say('Moti', 'Woof. (He is coming with you now.)', () => this.spot(this.dog.up, 1.7)); this.finish('dog'); }
    });

    add(fixed(p.helmet, 4.7, 0.2), 2.3, 1.8, () => (this.carrying || this.is('helmet') ? null : 'Pick up a helmet'), () => {
      this.carrying = true;
      this.hero.hold = 1;
      const m = this.props.helmets.pop();
      if (m) { m.removeFromParent(); m.position.set(0, 0, 0); this.hero.hand.add(m); }
      this.band.fx('pick');
      this.say('Builder', 'Over here! Is that for me?', () => this.spot(p.helmet.dir(-2.2, 0.6), 2.9));
    });
    add(fixed(p.helmet, -2.2, 1.2), 2.4, 2.8, () => (this.is('helmet') ? null : this.carrying ? 'Hand over the helmet' : 'Talk to the builder'), () => {
      const at = () => this.spot(p.helmet.dir(-2.2, 0.6), 2.9);
      if (!this.carrying) return this.say('Builder', 'I can’t go up there without a helmet. There are spares on the rack.', at);
      this.carrying = false;
      this.hero.hold = 0;
      this.hero.hand.clear();
      this.props.worker.helmet.visible = true;
      this.say('Builder', 'Helmet: yes. Vest: yes. Now the camera is happy too.', at);
      this.finish('helmet');
    });

    add(fixed(p.track, 0, -0.6), 2.6, 2.6, () => (!this.racing ? 'Let them learn' : this.school.laps ? 'Make them forget' : null), () => {
      if (this.racing) this.school = new School(this.props.circuit);
      this.racing = true;
      this.told = 0;
      this.band.fx('honk');
    });
    add(fixed(p.market, 0, 0.3), 2.8, 4.6, () => (this.bird.meals < PAGES.length ? 'Feed the parrot' : 'Listen to the parrot'), () => open('parrot'));
    add(fixed(p.lake, -3.2, -2.6), 2.8, 3.4, () => 'Float a paper boat', () => open('boat'));

    add(fixed(p.summary, 0, -1.2), 3.4, 3, () => (this.tower > 1 ? 'Shorten it' : null), () => this.shorten());
    add(fixed(p.arcade, 0, -1.8), 3.2, 3.4, () => 'Play Snake', () => open('snake'));
    add(fixed(p.easel, 0, -2.2), 3.2, 3.4, () => 'Paint', () => open('easel'));
    add(fixed(p.robot, 0, -0.6), 3.2, 4.6, () => 'Talk to the robot', () => { open('robot'); this.props.robot.talk = 1.5; });
    add(fixed(p.cinema, 0, -0.5), 4.6, 2.2, () => 'Get on the big screen', () => open('cinema'));
    add(fixed(p.board, 0, -2), 3.4, 3.4, () => 'Read the notices', () => { open('board'); this.finish('board'); });
    add(fixed(p.telescope, 1.6, -1.6), 2.8, 3.6, () => 'Look through it', () => open('stars'));
    add(fixed(p.radio, 0, -2.4), 4, 3.4, () => 'Tune the radio', () => { open('radio'); this.finish('radio'); });
    add(fixed(p.pill, 0, -1), 3.6, 3.4, () => (this.scanning > 0 ? null : 'Scan the pill'), () => { this.scanning = 1.7; this.props.scan.visible = true; this.band.fx('scan'); });
    add(fixed(p.rocket, 5.8, 3.2), 2.6, 2, () => (this.boost ? null : 'Bring the booster home'), () => this.launch());
  }

  private is(id: QuestId) { return ui.get().done.includes(id); }

  /** A marigold exclamation mark over anything still waiting for you. */
  private mark(id: QuestId) {
    if (id === 'computers') return;
    const s = SPOTS[id];
    const b = board(48, 96, (c, w, h) => { c.fillStyle = '#ffb000'; c.font = `900 ${h * 1.12}px "Anek Latin Variable", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('!', w / 2, h * 0.56); });
    const m = picture(1, 2, b.map, 1);
    const g = new THREE.Group();
    g.add(m);
    g.applyMatrix4(this.planet.at(this.planet.places[quest(id).place], s[0], s[2], 0, s[1]));
    this.scene.add(g);
    this.marks.set(id, g);
  }
  private unmark(id: QuestId) {
    const g = this.marks.get(id);
    if (!g) return;
    g.removeFromParent();
    const m = g.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    m.geometry.dispose();
    (m.material.uniforms.tMap.value as THREE.Texture).dispose();
    m.material.dispose();
    this.marks.delete(id);
  }

  // ---------------------------------------------------------------- things that happen

  finish(id: QuestId) {
    const s = ui.get();
    if (s.done.includes(id)) return;
    const done = [...s.done, id];
    const q = quest(id);
    this.band.has.add(q.adds);
    this.band.fx('win');
    this.unmark(id);
    this.burst(this.spot(this.me.up, 2), 40, [INK.marigold, INK.rani, INK.peacock, INK.parrot, INK.cream], 7);
    const all = done.length === QUESTS.length;
    ui.set({
      done, card: s.panel || id === 'board' ? s.card : id,
      toast: all
        ? { title: 'Every side quest, done', text: s.resume ? 'And the main one. You have seen the whole planet.' : 'The résumé is still where you left it.', n: Date.now() }
        : { title: `Side quest done, ${done.length} of ${QUESTS.length}`, text: `The planet’s song just gained ${/^an? |[^s]s$/.test(q.plays) ? '' : /^[aeiou]/.test(q.plays) ? 'an ' : 'a '}${q.plays}.`, n: Date.now() },
    });
  }

  /** Somebody speaks from a point in the world. Your own thoughts have none, and show as a line at the bottom. */
  say(who: string, text: string, at: (() => THREE.Vector3) | null = null) {
    this.sayAt = at;
    this.sayLeft = 2.4 + text.length * 0.055;
    ui.set({ say: { who, text, n: Date.now() } });
    for (let i = 0; i < Math.min(9, text.length / 6); i++) window.setTimeout(() => this.band.fx('talk'), i * 62);
  }

  /** Where feet go: the ground, or the jetty. */
  private floor(d: THREE.Vector3) { return Math.max(this.planet.floor(d), R + (this.props.deck(d) ?? -1)); }
  private spot(d: THREE.Vector3, high: number) { return V().copy(d).multiplyScalar(R + Math.max(this.planet.height(d), this.props.deck(d) ?? -9) + high); }

  private burst(at: THREE.Vector3, n: number, colors: number[], power: number, g = 9, size = 0.2) {
    if (this.calm) return;
    const up = V().copy(at).normalize();
    for (let i = 0; i < n; i++) {
      const p = this.parts[this.partAt];
      p.p.copy(at);
      p.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(power * 1.3).addScaledVector(up, power * (0.5 + Math.random() * 0.8));
      p.life = p.full = 0.5 + Math.random() * 0.8;
      p.size = size * (0.6 + Math.random() * 0.8);
      p.g = g;
      this.props.smoke.setColorAt(this.partAt, new THREE.Color(colors[i % colors.length]));
      this.partAt = (this.partAt + 1) % PARTS;
    }
    if (this.props.smoke.instanceColor) this.props.smoke.instanceColor.needsUpdate = true;
  }

  private shorten() {
    const p = this.planet.places.summary;
    const next = this.tower > 5 ? 5 : this.tower > 2 ? 2 : 1;
    this.props.pages.forEach((g, i) => { if (i >= next && g.visible) { g.visible = false; this.burst(this.spot(p.dir(0, -3), 0.8 + i * 0.86), 7, [0xfff3d9, 0xffd873, INK.violet], 5); } });
    this.tower = next;
    this.band.fx('hit');
    const at = () => this.spot(p.dir(0, -3), 1.4 + (this.tower > 1 ? this.tower * 0.86 : 3.4));
    if (next === 5) this.say('Tower', 'Half of that was the same sentence twice.', at);
    if (next === 2) this.say('Tower', 'Nearly. Keep the sources.', at);
    if (next === 1) { this.props.pages[0].visible = false; this.props.summary.visible = true; this.finish('summary'); }
  }

  /** Gives the parrot the next page to read and says what it was, or null when she has read them all. */
  feedParrot(): string | null {
    const page = PAGES[this.bird.meals];
    if (!page) return null;
    this.bird.read(page.text);
    this.props.polly.joy = 1.2;
    this.band.fx('eat');
    if (this.bird.meals === PAGES.length) this.finish('parrot');
    return page.name;
  }

  /** Writes a name in the sky behind the telescope, and looks up at it. */
  nameStars(name: string) {
    const clean = [...name.replace(/\s+/g, ' ').trim()].slice(0, 14).join('');
    if (!clean) return;
    this.starName = clean;
    this.props.stars(clean);
    keep(SAVED.stars, clean);
    // the stars hang 30 m behind the telescope and 12 m up
    const p = this.planet.places.telescope;
    this.camF.copy(p.up).multiplyScalar(R + 12).addScaledVector(p.front, -30).addScaledVector(p.side, 1.6);
    this.me.tidy(this.camF);
    this.me.face.copy(this.camF);
    this.pitch = -0.03;
    this.hands = 8;
    this.band.fx('boot');
    this.finish('telescope');
  }

  floatBoat() {
    this.props.launch();
    this.band.fx('splash');
    this.finish('boat');
  }

  /** Larger or smaller letters. */
  resizeLetters(by: number) {
    this.screen.resizeLetters(by);
    this.lens();
    keep(SAVED.letters, String(this.screen.size));
    ui.set({ size: this.screen.size });
  }

  /** Full colour, green screen, amber screen, and round again, once enough characters are found. */
  tint() {
    if (this.screen.look !== 'linux') return;
    if (!this.letters.unlocked) return this.host.toast('Something is locked', 'Pick up ten of the hidden characters to get the old green screen.');
    this.screen.tint = (this.screen.tint + 1) % 3;
    keep(SAVED.tint, String(this.screen.tint));
    this.band.fx('boot');
  }

  /** Saves a picture of the view and copies it as text. */
  photo() {
    const text = this.screen.text();
    photo(this.screen.still(), text, 'side-quests').then((news) => { if (!this.gone) this.host.toast('Say cheese', news); });
  }

  private drive(on: boolean) {
    if (on) {
      this.me.up.copy(this.car.up);
      this.me.face.copy(this.car.face);
      this.carSpeed = 0;
      this.band.fx('honk');
    } else {
      this.car.up.copy(this.me.up);
      this.car.face.copy(this.me.face);
      this.carSpeed = 0;
      const side = V().crossVectors(this.me.up, this.me.face).normalize();
      this.me.go(side, 1.7, this.camF);
      this.vel.set(0, 0, 0);
    }
    this.hero.sit = on ? 1 : 0;
    this.goal = null;
    ui.set({ driving: on });
  }

  honk() {
    this.band.fx('honk');
    if (!ui.get().driving) return;
    this.burst(this.spot(this.me.up, 2.4), 5, [INK.marigold], 3);
    if (this.dogFree) { this.props.dog.joy = 0.7; }
  }

  private launch() {
    this.goal = null;
    this.boost = { y: 64, v: -9, fuel: 1, state: 'fall', burn: 0, wait: 0 };
    ui.set({ rocket: { state: 'fall', height: 64, speed: 9, fuel: 1 }, card: null });
  }
  leaveRocket() { this.boost = null; this.props.rocket.open = 1; ui.set({ rocket: null }); }
  retryRocket() { this.launch(); }

  /** Changes how the whole planet is drawn. */
  setLook(look: Look, quiet = false) {
    if (ui.get().booting || look === this.screen.look) return;
    ui.set({ booting: look, panel: null });
    this.keys.clear();
    this.cover(() => {
      this.screen.setLook(look);
      this.lens();
      ui.set({ look });
      this.band.fx('boot');
      window.setTimeout(() => {
        ui.set({ booting: null });
        this.uncover();
        if (!quiet && ui.get().phase === 'play') this.finish('computers');
      }, this.calm ? 300 : 1150);
    });
  }

  private cover(then: () => void) { this.fade = { from: this.screen.veil, to: 1, t: 0, len: this.calm ? 0.01 : 0.34, then }; }
  private uncover() { this.fade = { from: 1, to: 0, t: 0, len: this.calm ? 0.01 : 0.6, then: null }; }

  travel(place: Place['id']) {
    if (ui.get().rocket) this.leaveRocket();
    ui.set({ panel: null, card: null });
    this.cover(() => {
      if (ui.get().driving) this.drive(false);
      const p = this.planet.places[place];
      this.me.up.copy(p.dir(place === 'rocket' ? 5.8 : 0, place === 'home' ? 3.4 : place === 'rocket' ? 5 : 4.6));
      this.me.face.copy(p.front).negate();
      this.me.tidy(this.me.face);
      this.camF.copy(this.me.face);
      this.vel.set(0, 0, 0);
      this.alt = 0;
      this.goal = null;
      if (this.dogFree) { this.dog.up.copy(p.dir(1.6, 5.6)); this.dog.face.copy(this.me.face); }
      this.snapCamera();
      this.uncover();
    });
  }

  play(sound: boolean) {
    if (sound) this.band.start().catch(() => undefined);
    ui.set({ phase: 'play', sound });
    if (this.calm) { this.swoop = -1; this.snapCamera(); } else this.swoop = 0;
    window.setTimeout(() => { if (!this.gone) this.say('You', ui.get().done.length ? 'Right. Where was I?' : 'So. Résumé first. Straight there. No distractions.'); }, this.calm ? 200 : 2900);
  }
  sound(on: boolean) { if (on) this.band.start().catch(() => undefined); else this.band.stop(); ui.set({ sound: on }); }

  // ---------------------------------------------------------------- input

  key(code: string, down: boolean) {
    if (down) this.keys.add(code); else this.keys.delete(code);
    if (down && /^(Key[WASD]|Arrow)/.test(code)) this.goal = null;
  }
  release() { this.keys.clear(); this.stick.set(0, 0); this.hands = 0; }
  joystick(x: number, y: number) { this.stick.set(x, y); if (x || y) this.goal = null; }
  look(dx: number, dy: number) {
    this.camF.applyAxisAngle(this.me.up, -dx * 0.0052);
    this.pitch = clamp(this.pitch + dy * 0.004, -0.05, 1.15);
    this.hands = 1.6;
  }
  jump() {
    if (this.boost || ui.get().panel || this.alt > 0.05 || ui.get().driving) return;
    this.vy = 8.6;
    this.alt = 0.06;
    this.hero.jump();
    this.band.fx('jump');
  }
  act() {
    const s = ui.get();
    if (s.panel || s.phase !== 'play') return;
    if (this.boost) { if (this.boost.state === 'crashed' && this.boost.wait > 0.7) this.retryRocket(); return; }
    if (s.driving) return this.drive(false);
    this.near?.act();
  }
  /** Walk to wherever the page was clicked. */
  tap(x: number, y: number) {
    this.screen.ripple(x, y, 1);
    if (ui.get().phase !== 'play' || this.boost || ui.get().panel) return;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.camera);
    const hit = ray.ray.intersectSphere(new THREE.Sphere(V(), R + 0.4), V());
    if (!hit) return;
    this.goal = hit.normalize();
    this.goalAge = 0;
    this.burst(this.spot(this.goal, 0.2), 5, [INK.marigold], 1.6, 5, 0.13);
  }
  ripple(x: number, y: number, s: number) { this.screen.ripple(x, y, s); }

  // ---------------------------------------------------------------- the camera on the drive-in screen

  async openCamera() {
    if (this.video || ui.get().camera === 'asking') return;
    const mine = ++this.shoot, late = () => this.gone || mine !== this.shoot;
    ui.set({ camera: 'asking' });
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); } catch (e) {
      if (!late()) ui.set({ camera: (e as Error)?.name === 'NotAllowedError' ? 'blocked' : (e as Error)?.name === 'NotReadableError' ? 'failed' : 'missing' });
      return;
    }
    const video = document.createElement('video');
    let end: (() => void) | null = null;
    const close = () => { end?.(); end = null; stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
    // the window may have been closed while the browser was still asking
    if (late() || ui.get().panel !== 'cinema') { close(); if (!late()) ui.set({ camera: 'off' }); return; }
    this.closeCamera = close;
    stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (!late()) this.shutCamera(); });
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play().catch(() => undefined);
    if (late()) return;
    this.video = video;
    ui.set({ camera: 'on', panel: null });
    this.finish('cinema');
    try {
      const { watch } = await import('./feelings');
      const stop = await watch(video, (faces) => {
        if (late()) return;
        this.faces = faces;
        const word = faces[0]?.word ?? null;
        if (word !== ui.get().feeling) ui.set({ feeling: word });
      }, late);
      if (late()) stop(); else end = stop;
    } catch { /* the picture still plays without the reading */ }
  }
  shutCamera() {
    this.shoot++;
    this.closeCamera?.();
    this.closeCamera = this.video = null;
    this.faces = [];
    ui.set({ camera: 'off', feeling: null });
  }

  // ---------------------------------------------------------------- pictures inside the world

  hangPainting(url: string) {
    const i = new Image();
    i.onload = () => this.props.easel.redraw((c, w, h) => c.drawImage(i, 0, 0, w, h));
    i.src = url;
  }

  /** The cover of the current track goes on the radio. */
  setArt(url?: string) {
    if ((url ?? '') === this.art) return;
    this.art = url ?? '';
    if (!url) return this.props.cover.redraw(idleCover);
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => { if (this.art === url) this.props.cover.redraw((c, w, h) => c.drawImage(i, 0, 0, w, h)); };
    i.onerror = () => { this.art = ''; };
    i.src = url;
  }

  private arcadeScreen(t: number) {
    const s = this.snake;
    if (t < s.next) return;
    s.next = t + 0.12;
    s.trail.push(s.x + s.y * 16);
    if (s.trail.length > 9) s.trail.shift();
    if (s.y % 2) s.x--; else s.x++;
    if (s.x > 14) { s.x = 14; s.y = (s.y + 1) % 12; } else if (s.x < 1) { s.x = 1; s.y = (s.y + 1) % 12; }
    this.props.arcade.redraw((c, w, h) => {
      c.fillStyle = '#14122b'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#3fbf5f'; s.trail.forEach((q) => c.fillRect((q % 16) * 6, Math.floor(q / 16) * 6, 6, 6));
      c.fillStyle = '#ffb000'; c.fillRect(s.x * 6, s.y * 6, 6, 6);
      c.fillStyle = '#ff3d7f'; c.fillRect(66, 48, 6, 6);
    });
  }

  private cinemaScreen(t: number) {
    const v = this.video;
    if (!v && t < this.film) return;
    this.film = t + 0.1;
    this.props.cinema.redraw((c, w, h) => {
      if (v && v.readyState > 1) {
        const r = Math.max(w / v.videoWidth, h / v.videoHeight);
        c.save();
        c.translate(w, 0);
        c.scale(-1, 1);
        c.filter = 'contrast(1.25) saturate(1.5) brightness(1.1)';
        c.drawImage(v, (w - v.videoWidth * r) / 2, (h - v.videoHeight * r) / 2, v.videoWidth * r, v.videoHeight * r);
        c.restore();
        // the picture is mirrored, the words are not
        const tall = this.faces.length > 1 ? 23 : 30;
        c.font = `600 ${tall}px "Anek Latin Variable", sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineWidth = 3;
        for (const f of this.faces) {
          const side = f.side * r * 0.86, x = w / 2 - (f.x - v.videoWidth / 2) * r, y = h / 2 + (f.y - v.videoHeight / 2) * r;
          c.strokeStyle = '#ffb000';
          c.strokeRect(x - side / 2, y - side / 2, side, side);
          // light on dark, and as large as it goes: these letters are drawn again out of letters
          const most = this.faces.length > 1 ? w / 2 : w, wide = Math.min(most, c.measureText(f.word).width + 10), tx = clamp(x, wide / 2, w - wide / 2), ty = clamp(y - side / 2, tall / 2, h - tall / 2);
          c.fillStyle = '#14122b';
          c.fillRect(tx - wide / 2, ty - tall / 2, wide, tall);
          c.fillStyle = '#ffd873';
          c.fillText(f.word, tx, ty + 2, wide - 6);
        }
        return;
      }
      c.fillStyle = '#ffd873'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffb000'; c.beginPath(); c.moveTo(w / 2, h / 2); c.arc(w / 2, h / 2, 160, -1.57, -1.57 + (t % 1) * 6.283); c.fill();
      c.strokeStyle = '#2a1f3d'; c.lineWidth = 4;
      [28, 44].forEach((r) => { c.beginPath(); c.arc(w / 2, h / 2, r, 0, 7); c.stroke(); });
      c.fillStyle = '#2a1f3d'; c.font = '900 60px "Anek Latin Variable", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(3 - (Math.floor(t) % 3)), w / 2, h / 2 + 6);
    });
  }

  // ---------------------------------------------------------------- every frame

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    this.screen.resize(w, h, this.eased ? Math.max(1, dpr * 0.67) : dpr);
    this.lens();
    if (this.screen.size !== ui.get().size) ui.set({ size: this.screen.size });
  }
  private lens() {
    this.camera.aspect = this.screen.aspect;
    this.camera.fov = this.camera.aspect < 0.8 ? 66 : 52;
    this.camera.updateProjectionMatrix();
  }

  run() {
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const gap = (now - this.last) / 1000;
      this.last = now;
      if (document.hidden) return;
      this.frame(Math.min(0.05, gap || 0.016));
      this.ease(gap);
    };
    this.last = performance.now();
    this.raf = requestAnimationFrame(loop);
  }

  /** If pictures keep coming slowly, draw fewer dots, then fewer letters. Each happens once and stays. */
  private ease(gap: number) {
    const p = this.pace;
    if (this.eased > 1 || gap > 0.25 || this.t < 3) return;
    p.frames++;
    p.time += gap;
    if (p.time < 2) return;
    p.slow = p.frames / p.time < 28 ? p.slow + 1 : 0;
    p.frames = p.time = 0;
    if (p.slow < 3) return;
    p.slow = 0;
    this.eased++;
    if (this.eased === 2 && recall(SAVED.letters) === null) this.screen.size = Math.min(SIZE_NAMES.length - 1, this.screen.size + 1);
    this.resize(this.w, this.h);
  }

  frame(dt: number) {
    this.t += dt;
    const t = this.t, s = ui.get();
    const beat = this.band.pulse(t);
    light.uTime.value = t;
    light.uBeat.value = beat;

    const f = this.fade;
    if (f.t < 1) {
      f.t = Math.min(1, f.t + dt / f.len);
      this.screen.veil = f.from + (f.to - f.from) * f.t;
      if (f.t >= 1 && f.then) { const then = f.then; f.then = null; then(); }
    }

    if (s.phase === 'play' && !s.panel && !this.boost) this.move(dt);
    else if (s.phase === 'play' && this.boost) this.fly(dt);
    this.animate(dt, t, beat);
    for (const e of this.extras) e.update(dt, t, beat);
    this.shows(dt, t);
    if (s.phase === 'title' || s.phase === 'loading') this.titleShot(t);
    else { this.screen.sweep = -1; this.follow(dt); }
    this.pins(dt);
    this.screen.render(this.scene, this.camera, t, dt);
  }

  /** Screens inside the world only play while somebody could see them. */
  private shows(dt: number, t: number) {
    const s = ui.get(), playing = s.phase === 'play';
    const close = (id: Place['id'], d: number) => playing && this.me.up.angleTo(this.planet.places[id].up) * R < d;
    if (close('arcade', 34)) this.arcadeScreen(t);
    if (close('cinema', 44)) this.cinemaScreen(t);
    else if (this.closeCamera || s.camera === 'asking') this.shutCamera();
    if (close('lake', 50)) this.props.drift(t, dt);
    if (close('track', 40)) this.lesson(dt);
    this.listen(dt);
    if (playing && t > this.asked) { this.asked = t + 0.25; this.point(); }
  }

  /** What the air sounds like from here. */
  private listen(dt: number) {
    const s = ui.get(), up = this.me.up, playing = s.phase === 'play';
    const to = (id: Place['id'], full: number, none: number) => (playing ? nearness(up.angleTo(this.planet.places[id].up) * R, full, none) : 0);
    const track = to('track', 10, 38);
    this.air.update(dt, {
      speed: s.panel || !playing ? 0 : s.driving ? Math.abs(this.carSpeed) / 20 : this.vel.length() / 8.6,
      height: this.boost ? this.boost.y / 80 : this.alt / 6,
      water: playing ? Math.max(...this.planet['ponds'].map((p) => nearness(up.angleTo(p.dir) * R - p.r, 2, 22))) : 0,
      night: smooth(-0.15, 0.25, -up.dot(this.planet.sun)),
      market: to('market', 7, 30), arcade: to('arcade', 4, 18), crowd: track * (this.racing ? 1 : 0.35), tyres: this.racing ? to('track', 8, 34) : 0,
      hush: !playing ? 0.4 : s.panel ? 0.6 : 0,
    });
  }

  /** The cars practise while somebody is there to see it. */
  private lesson(dt: number) {
    const news = this.racing ? this.school.step(dt) : [];
    this.props.race(this.school, dt);
    const at = () => this.spot(this.planet.places.track.dir(0, -0.6), 3);
    for (const n of news) {
      if (n.what === 'crash') {
        this.burst(this.props.carSpot(n.car), 7, [0xfff0cf, 0x9a8fb0, INK.marigold], 2.6, 3, 0.2);
        this.band.fx('hit', 0.3);
        if (!this.told) { this.told = 1; this.say('Pit wall', 'Everyone crashes at first. Watch what they do at that corner next time.', at); }
      } else if (this.told < 2) {
        this.told = 2;
        this.say('Pit wall', `A clean lap, ${n.time!.toFixed(1)} seconds. Nobody told them how.`, at);
        this.finish('track');
      }
    }
  }

  /** Which waiting quest is closest, and which way to go. */
  private point() {
    const s = ui.get(), me = this.me.up;
    let near: QuestId | null = null, least = 9, toward = me;
    for (const q of QUESTS) {
      if (s.done.includes(q.id)) continue;
      const [x, , z] = SPOTS[q.id], d = this.planet.places[q.place].dir(x, z), a = me.angleTo(d);
      if (a < least) { least = a; near = q.id; toward = d; }
    }
    if (!near) { if (s.next) ui.set({ next: null }); return; }
    const flat = V().copy(toward).addScaledVector(me, -toward.dot(me)), right = V().crossVectors(this.camF, me);
    const turn = Math.round(THREE.MathUtils.radToDeg(Math.atan2(flat.dot(right), flat.dot(this.camF))) / 15) * 15;
    const metres = Math.round(least * R);
    if (s.next?.id !== near || s.next.metres !== metres || s.next.turn !== turn) ui.set({ next: { id: near, metres, turn } });
  }

  private move(dt: number) {
    const me = this.me, s = ui.get();
    const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    let ix = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stick.x;
    let iy = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.stick.y;
    const len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; }
    const right = V().crossVectors(this.camF, me.up);
    const wish = V().copy(this.camF).multiplyScalar(iy).addScaledVector(right, ix);
    if (this.goal) {
      const far = me.up.angleTo(this.goal) * R;
      this.goalAge += dt;
      if (far < (s.driving ? 2 : 0.5) || this.goalAge > 14) this.goal = null;
      else { wish.copy(this.goal).addScaledVector(me.up, -this.goal.dot(me.up)).normalize().multiplyScalar(Math.min(1, far / 1.4)); }
    }
    const push = Math.min(1, wish.length());
    const wet = this.planet.wet(me.up) && this.props.deck(me.up) === null;

    if (s.driving) {
      let turn = 0;
      if (push > 0.05) {
        const dir = V().copy(wish).normalize();
        turn = Math.atan2(V().crossVectors(me.face, dir).dot(me.up), me.face.dot(dir));
        me.face.applyAxisAngle(me.up, clamp(turn, -1, 1) * dt * 3.1 * Math.min(1, 0.25 + this.carSpeed / 8));
        me.tidy(me.face);
      }
      this.steer += (clamp(turn, -1, 1) - this.steer) * Math.min(1, dt * 8);
      this.carSpeed += (push * (wet ? 6 : 19) * (1 - Math.min(0.55, Math.abs(turn) * 0.3)) - this.carSpeed) * Math.min(1, dt * (push ? 1.5 : 2.2));
      if (this.carSpeed > 0.05) me.go(me.face, this.carSpeed * dt, this.camF);
      if (this.carSpeed > 6 && Math.random() < dt * 22) this.burst(this.spot(V().copy(me.up).addScaledVector(me.face, -1.5 / R).normalize(), 0.25), 1, [0xe8c9a0, 0xb08a7a], 1.4, 1, 0.26);
      this.band.rumble(this.carSpeed / 40);
      this.vel.copy(me.face).multiplyScalar(this.carSpeed);
    } else {
      const top = wet ? 4.6 : 8.6;
      this.vel.lerp(wish.multiplyScalar(top), Math.min(1, dt * (this.alt > 0.05 ? 3 : 11)));
      const v = this.vel.length();
      if (v > 0.06) {
        const dir = V().copy(this.vel).normalize();
        me.turn(dir, dt * 13);
        me.go(dir, v * dt, this.camF, this.vel);
        this.stepped += v * dt;
        if (this.stepped > 1.7 && this.alt < 0.05) {
          this.stepped = 0;
          this.band.fx(wet ? 'splash' : 'step');
          this.burst(this.spot(me.up, 0.1), 2, wet ? [0x9ff0ff, 0xffffff] : [0xe8c9a0, 0x9fc07a], wet ? 2.4 : 1.1, 5, 0.13);
        }
      }
    }

    if (this.alt > 0 || this.vy > 0) {
      this.vy -= (this.moonLeft > 0 ? 5.2 : 23) * dt;
      this.alt += this.vy * dt;
      if (this.alt <= 0) { this.alt = 0; this.vy = 0; this.hero.land(); this.band.fx('land'); this.burst(this.spot(me.up, 0.1), 5, [0xe8c9a0], 2, 5, 0.15); }
    }

    // walls: anything solid pushes you back around it
    const mine = s.driving ? 1.15 : 0.42;
    for (const c of this.planet.colliders) {
      const cos = me.up.dot(c.dir);
      if (cos < 0.985) continue;
      const gap = Math.acos(Math.min(1, cos)) * R, need = c.r + mine;
      if (gap >= need || gap < 1e-4) continue;
      const out = V().copy(me.up).addScaledVector(c.dir, -cos).normalize();
      me.up.copy(c.dir).multiplyScalar(Math.cos(need / R)).addScaledVector(out, Math.sin(need / R)).normalize();
      if (s.driving && this.carSpeed > 8) { this.band.fx('hit', 0.6); this.carSpeed *= 0.45; }
      if (this.goal && this.goalAge > 0.6 && this.vel.length() < 1) this.goal = null;
    }
    [me.face, this.camF].forEach((v) => me.tidy(v));

    // the view drifts round behind you, unless you are steering it yourself
    this.hands = Math.max(0, this.hands - dt);
    if (!this.hands && push > 0.1) {
      const a = Math.atan2(V().crossVectors(this.camF, me.face).dot(me.up), this.camF.dot(me.face));
      if (Math.abs(a) < 2.5) this.camF.applyAxisAngle(me.up, a * Math.min(1, dt * (s.driving ? 2.4 : this.goal ? 1.6 : 1.15)));
    }

    // what is in reach
    let best: Thing | null = null, least = 1;
    if (!s.driving) for (const o of this.things) {
      const d = (me.up.angleTo(o.dir()) * R) / o.r;
      if (d < least && o.label()) { best = o; least = d; }
    }
    this.near = best;
    const label = s.driving ? 'Get out' : best?.label() ?? null;
    if (label !== s.action) ui.set({ action: label });
    if (s.card && this.cardAt && me.up.angleTo(this.cardAt) * R > 9) ui.set({ card: null });
  }
  /** Where the open card was earned, so walking off closes it. */
  private get cardAt() {
    const c = ui.get().card;
    if (!c) return null;
    return c === 'dog' ? null : this.planet.places[quest(c).place].up;
  }

  private fly(dt: number) {
    const b = this.boost!;
    const hold = this.keys.has('Space') || this.keys.has('KeyE') || this.keys.has('Enter') || this.keys.has('Thrust');
    if (b.state === 'fall') {
      b.burn += ((hold && b.fuel > 0 ? 1 : 0) - b.burn) * Math.min(1, dt * 12);
      b.fuel = Math.max(0, b.fuel - b.burn * dt * 0.21);
      b.v += (-9.5 + b.burn * 23) * dt;
      b.y += b.v * dt;
      if (b.y > 80) { b.y = 80; b.v = Math.min(0, b.v); }
      this.band.rumble(b.burn * 1.6);
      const pad = this.planet.places.rocket.dir(0, -3);
      if (b.burn > 0.3 && Math.random() < dt * 60) this.burst(this.spot(pad, Math.max(0.6, b.y - 1.5)), 2, [0xffb000, 0xfff0cf, 0x9a8fb0], b.y < 8 ? 6 : 2, 1, 0.4);
      if (b.y <= 0) {
        b.y = 0;
        const ok = b.v > -5.2;
        b.state = ok ? 'landed' : 'crashed';
        b.burn = 0;
        if (ok) { this.finish('rocket'); this.burst(this.spot(pad, 2), 60, [INK.marigold, INK.rani, INK.peacock, INK.cream], 12, 7, 0.36); }
        else { this.band.fx('boom'); this.burst(this.spot(pad, 2), 110, [INK.red, INK.marigold, INK.cream, INK.dark], 15, 8, 0.55); this.screen.ripple(this.w / 2, this.h * 0.6, 2.4); }
      }
      const now = { state: b.state, height: Math.round(b.y), speed: Math.round(-b.v), fuel: Math.round(b.fuel * 50) / 50 }, old = ui.get().rocket;
      if (!old || old.state !== now.state || old.height !== now.height || old.speed !== now.speed || old.fuel !== now.fuel) ui.set({ rocket: now });
    } else b.wait += dt;
  }

  private animate(dt: number, t: number, beat: number) {
    const s = ui.get(), me = this.me, p = this.props;
    const playing = s.phase === 'play' && !s.panel && !this.boost;
    const v = playing ? this.vel.length() : 0;
    const floor = this.floor(me.up);
    if (s.driving) {
      stand(me.up, me.face, floor, p.rickshaw.root.matrix);
      stand(me.up, me.face, floor, this.hero.root.matrix);
      this.hero.root.matrix.multiply(new THREE.Matrix4().makeTranslation(0, 0.62, -0.28));
    } else {
      stand(this.car.up, this.car.face, this.floor(this.car.up), p.rickshaw.root.matrix);
      stand(me.up, me.face, floor + this.alt, this.hero.root.matrix);
    }
    [p.rickshaw.root, this.hero.root].forEach((o) => { o.matrixAutoUpdate = false; o.matrixWorldNeedsUpdate = true; });
    this.hero.update(dt, s.driving ? 0 : v, this.alt > 0.05, beat);
    p.rickshaw.update(dt, s.driving && playing ? this.carSpeed : 0, s.driving ? this.steer : 0, s.driving ? t : 0);

    // the dog trots after you once you are friends
    let pace = 0;
    if (this.dogFree && s.phase === 'play') {
      const gap = this.dog.up.angleTo(me.up) * R;
      if (gap > 2.4) {
        const to = V().copy(me.up).addScaledVector(this.dog.up, -me.up.dot(this.dog.up)).normalize();
        pace = Math.min(s.driving ? 20 : 11, (gap - 2) * 3.4);
        this.dog.turn(to, dt * 9);
        this.dog.go(this.dog.face, pace * dt);
        this.dog.tidy(this.dog.face);
      }
    }
    stand(this.dog.up, this.dog.face, this.floor(this.dog.up), p.dog.root.matrix);
    p.dog.root.matrixAutoUpdate = false;
    p.dog.root.matrixWorldNeedsUpdate = true;
    p.dog.update(dt, pace);

    p.worker.update(t);
    p.robot.update(t, dt);
    p.polly.update(t, dt);
    p.speakers.forEach((m, i) => m.scale.setScalar(1 + beat * (i ? 0.13 : 0.1)));
    p.coverMesh.scale.setScalar(1 + beat * 0.03);
    this.planet.clouds.rotation.y = t * 0.008;
    this.planet.moon.position.set(Math.cos(t * 0.02 + 2.6) * 88, 34, Math.sin(t * 0.02 + 2.6) * 88);
    this.spin.rotation.y = -t * 0.12;
    this.ring.visible = s.phase !== 'play' || (this.swoop >= 0 && this.swoop < 0.6);
    light.uFog.value = s.phase === 'play' ? smooth(0.4, 1, this.swoop < 0 ? 1 : this.swoop) : 0;
    this.marks.forEach((g, id) => { const m = g.children[0]; m.position.y = Math.sin(t * 3 + id.length) * 0.22; m.rotation.y = t * 1.6; m.visible = s.phase === 'play' && !this.boost && !(id === 'telescope' && s.panel === 'stars'); });

    if (this.scanning > 0) {
      this.scanning -= dt;
      p.scan.position.x = Math.sin((1.7 - this.scanning) * 3.7) * 4.2;
      if (this.scanning <= 0) {
        p.scan.visible = false;
        this.moonLeft = 75;
        ui.set({ moon: true });
        this.say('Scanner', 'Possible side effect: moon gravity. Try a jump.', () => this.spot(this.planet.places.pill.dir(0, -3), 4.4));
        this.finish('pill');
      }
    }
    if (this.moonLeft > 0) { this.moonLeft -= dt; if (this.moonLeft <= 0) ui.set({ moon: false }); }

    const b = this.boost;
    p.rocket.root.position.copy(this.spot(this.planet.places.rocket.dir(0, -3), 0.35 + (b ? b.y : 0)));
    p.rocket.root.visible = !(b?.state === 'crashed');
    p.rocket.open += ((b && b.state === 'fall' && b.y > 22 ? 0 : 1) - p.rocket.open) * Math.min(1, dt * 5);
    p.rocket.update(t, b ? b.burn : 0);

    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), size = V();
    this.parts.forEach((a, i) => {
      if (a.life > 0) {
        a.life -= dt;
        a.v.addScaledVector(V().copy(a.p).normalize(), -a.g * dt);
        a.p.addScaledVector(a.v, dt);
      }
      m.compose(a.p, q, size.setScalar(a.life > 0 ? a.size * Math.min(1, (a.life / a.full) * 2) : 0));
      p.smoke.setMatrixAt(i, m);
    });
    p.smoke.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- where we look from

  private titleShot(t: number) {
    const { aspect, fov } = this.camera, slope = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    // the words take a column on the left, or the bottom of a tall window; the planet gets the middle of what is left
    const tall = aspect < 1.15;
    let far, x = 0, y = 0;
    if (tall) {
      const room = Math.max(this.h * 0.42, this.h - 410);
      const r = Math.min(room * 0.42, this.w * 0.42) / (this.h / 2);
      far = 41 / (r * slope);
      y = 1 - room / this.h;
    } else {
      const words = clamp(this.w * 0.05, 18, 76) + 480 + 16, edge = Math.min(0.1, (words / this.w) * 2 - 1);
      // the ring of letters is 48 m out, and looks wider still where it comes towards us
      far = Math.max(Math.hypot(54 / (((1 - edge) / 2) * aspect * slope), 54), 41 / (0.84 * slope));
      // a little left of the middle, because the right side is stretched most
      x = ((1 + edge) / 2) * 0.94;
    }
    const a = t * 0.05 + 0.9;
    // turn slowly round the sunlit side
    const b = 0.95 + Math.sin(a) * 0.4;
    const dir = V(Math.cos(b), 0.3 + Math.sin(a) * 0.08, Math.sin(b)).normalize();
    this.camPos.copy(dir).multiplyScalar(far);
    this.camera.position.copy(this.camPos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
    const side = V(1, 0, 0).applyQuaternion(this.camera.quaternion), up = V(0, 1, 0).applyQuaternion(this.camera.quaternion);
    this.camLook.set(0, 0, 0).addScaledVector(side, -x * far * slope * aspect).addScaledVector(up, -y * far * slope);
    this.camera.lookAt(this.camLook);
    // now and then a line of light crosses, and every letter it touches is dealt again
    const pass = (t % 7) / 1.8;
    this.screen.sweep = !this.calm && t > 5 && pass < 1 ? pass * 1.3 - 0.15 : -1;
    // the ring keeps a slight tilt toward us, so the name crosses the front of the planet
    const axis = V().copy(up).addScaledVector(dir, 0.2).addScaledVector(side, -0.14).normalize();
    stand(axis, dir, 0, this.ring.matrix);
    this.ring.matrixAutoUpdate = false;
    this.ring.matrixWorldNeedsUpdate = true;
  }

  private wanted() {
    const me = this.me, s = ui.get();
    if (this.boost) {
      const p = this.planet.places.rocket, y = this.boost.y;
      const pad = this.spot(p.dir(0, -3), 0);
      const pos = this.spot(p.dir(7, 15), 5 + y * 0.32);
      return { pos, look: V().copy(pad).addScaledVector(p.up, 3 + y * 0.8), up: p.up };
    }
    const tall = this.camera.aspect < 0.8;
    const far = (s.driving ? 10.5 : 7.6) * (tall ? 1.22 : 1) + this.alt * 0.25, floor = this.floor(me.up);
    const look = V().copy(me.up).multiplyScalar(floor + 1.55 + this.alt * 0.7).addScaledVector(this.camF, 1.4);
    const pos = V().copy(me.up).multiplyScalar(floor + 1.7 + Math.sin(this.pitch) * far + this.alt * 0.6).addScaledVector(this.camF, -Math.cos(this.pitch) * far);
    const d = V().copy(pos).normalize();
    const least = this.floor(d) + 0.8;
    if (pos.length() < least) pos.setLength(least);
    return { pos, look, up: me.up };
  }
  private snapCamera() { const w = this.wanted(); this.camPos.copy(w.pos); this.camLook.copy(w.look); this.camera.up.copy(w.up); }

  private follow(dt: number) {
    const w = this.wanted();
    if (this.swoop >= 0) {
      this.swoop = Math.min(1, this.swoop + dt / 3);
      const e = smooth(0, 1, this.swoop);
      // spiral in: turn the direction first, then lose the height
      const from = V().copy(this.camPos).normalize(), to = V().copy(w.pos).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(from, to);
      const dir = from.applyQuaternion(new THREE.Quaternion().slerp(q, Math.min(1, e * 0.12 + (this.swoop > 0.97 ? 1 : 0))));
      const high = THREE.MathUtils.lerp(this.camPos.length(), w.pos.length(), Math.min(1, 0.012 + e * e * 0.11));
      this.camPos.copy(dir).multiplyScalar(high);
      this.camPos.lerp(w.pos, Math.pow(e, 5));
      this.camLook.lerp(w.look, 0.03 + e * 0.12);
      this.camera.up.lerp(w.up, 0.02 + e * 0.12).normalize();
      if (this.swoop >= 1) this.swoop = -1;
    } else {
      const k = 1 - Math.exp(-dt * (this.boost ? 4 : 9));
      this.camPos.lerp(w.pos, k);
      this.camLook.lerp(w.look, 1 - Math.exp(-dt * (this.boost ? 6 : 13)));
      this.camera.up.lerp(w.up, k).normalize();
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.band.setNear(clamp(1 - (this.me.up.angleTo(this.planet.places.radio.up) * R) / 60, 0, 1));
  }

  /** Moves page elements to follow points in the world, snapped to the letter grid. */
  private pins(dt: number) {
    const s = ui.get();
    const pin = (el: HTMLElement | null, at: THREE.Vector3 | null, w = 0) => {
      if (!el) return;
      const p = at && V().copy(at).project(this.camera);
      if (!p || p.z > 1) { el.style.visibility = 'hidden'; return; }
      const half = Math.min(this.w / 2, (el.offsetWidth || w) / 2 + 8);
      const x = clamp((p.x * 0.5 + 0.5) * this.w, half, this.w - half), y = clamp((0.5 - p.y * 0.5) * this.h, (el.offsetHeight || 0) + 70, this.h - 24);
      el.style.visibility = 'visible';
      el.style.transform = `translate(${Math.round(x / this.screen.cw) * this.screen.cw}px, ${Math.round(y / this.screen.ch) * this.screen.ch}px) translate(-50%, -100%)`;
    };
    const showing = s.phase === 'play' && !s.panel && !this.boost && this.swoop < 0;
    pin(this.tagAction, showing && !s.driving && this.near ? this.spot(this.near.dir(), this.near.high) : null);
    if (this.sayLeft > 0) { this.sayLeft -= dt; if (this.sayLeft <= 0) { ui.set({ say: null }); this.sayAt = null; } }
    pin(this.tagSay, s.say && this.sayAt && !s.panel ? this.sayAt() : null);
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.stops.forEach((f) => f());
    this.shutCamera();
    this.extras.forEach((e) => e.dispose?.());
    this.air.dispose();
    this.band.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); });
    this.screen.dispose();
  }
}
