import * as THREE from 'three';
import { board, hex, INK, Kit, picture, plain } from './kit';

const TAU = Math.PI * 2;

/** A solid that turns around its own origin, for arms, legs and wheels. */
function joint(parent: THREE.Object3D, x: number, y: number, z: number, build: (k: Kit) => void) {
  const k = new Kit();
  build(k);
  const m = k.mesh();
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/** The player: pink hoodie, marigold backpack, headphones always on. */
export class Hero {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  private legs: THREE.Mesh[];
  private arms: THREE.Mesh[];
  private head: THREE.Mesh;
  readonly hand = new THREE.Group();
  private t = 0;
  private stretch = 0;
  hold = 0;
  sit = 0;

  constructor() {
    this.root.add(this.body);
    joint(this.body, 0, 0, 0, (k) => {
      k.cyl(0.3, 0.38, 0.66, INK.rani, { y: 0.58 }, 7).box(0.5, 0.2, 0.44, INK.rani, { y: 1.22 });
      k.box(0.44, 0.52, 0.24, INK.marigold, { y: 0.98, z: -0.36 }).box(0.34, 0.2, 0.1, 0xffd873, { y: 0.86, z: -0.5 }).box(0.06, 0.5, 0.05, INK.peacock, { y: 1, z: 0.34, x: 0.17 }).box(0.06, 0.5, 0.05, INK.peacock, { y: 1, z: 0.34, x: -0.17 });
    });
    this.head = joint(this.body, 0, 1.34, 0, (k) => {
      k.box(0.6, 0.54, 0.54, INK.skin, { y: 0.28 });
      k.box(0.68, 0.22, 0.62, INK.hair, { y: 0.56, z: -0.03, glow: 0.3 }).box(0.68, 0.42, 0.18, INK.hair, { y: 0.4, z: -0.26, glow: 0.3 }).box(0.3, 0.16, 0.2, INK.hair, { y: 0.66, z: 0.2, x: 0.1, rz: 0.2 });
      k.box(0.09, 0.12, 0.03, 0x1a1024, { x: 0.15, y: 0.28, z: 0.275 }).box(0.09, 0.12, 0.03, 0x1a1024, { x: -0.15, y: 0.28, z: 0.275 });
      k.ring(0.42, 0.07, INK.peacock, { y: 0.34, glow: 0.4 }, Math.PI).rod(0.2, 0.18, INK.peacock, { x: 0.4, y: 0.3, rz: Math.PI / 2, glow: 0.4 }, 8).rod(0.2, 0.18, INK.peacock, { x: -0.4, y: 0.3, rz: Math.PI / 2, glow: 0.4 }, 8);
    });
    const leg = (k: Kit) => { k.box(0.22, 0.5, 0.26, INK.denim, { y: -0.24 }).box(0.25, 0.16, 0.4, INK.white, { y: -0.52, z: 0.06 }); };
    this.legs = [joint(this.body, 0.17, 0.6, 0, leg), joint(this.body, -0.17, 0.6, 0, leg)];
    const arm = (k: Kit) => { k.box(0.17, 0.5, 0.2, 0xe02a6d, { y: -0.22 }).box(0.16, 0.14, 0.18, INK.skin, { y: -0.52 }); };
    this.arms = [joint(this.body, 0.42, 1.2, 0, arm), joint(this.body, -0.42, 1.2, 0, arm)];
    this.hand.position.set(0, 1.5, 0.62);
    this.body.add(this.hand);
  }

  land() { this.stretch = -0.28; }
  jump() { this.stretch = 0.22; }

  update(dt: number, speed: number, air: boolean, beat: number) {
    const go = Math.min(1, speed / 9);
    this.t += dt * (3 + speed * 1.35);
    this.stretch *= Math.exp(-dt * 9);
    const swing = Math.sin(this.t) * go;
    const seat = this.sit;
    this.legs[0].rotation.x = seat ? -1.5 : air ? -0.9 : swing * 1.05;
    this.legs[1].rotation.x = seat ? -1.5 : air ? 0.5 : -swing * 1.05;
    this.arms[0].rotation.x = seat ? -1.1 : this.hold ? -1.45 : air ? -2.5 : -swing * 1.15;
    this.arms[1].rotation.x = seat ? -1.1 : this.hold ? -1.45 : air ? -2.5 : swing * 1.15;
    this.arms[0].rotation.z = air ? 0.5 : 0.1;
    this.arms[1].rotation.z = air ? -0.5 : -0.1;
    // standing still, the head nods along with whatever is playing
    const nod = go < 0.1 ? beat : 0;
    this.head.rotation.x = nod * 0.2;
    this.head.rotation.z = Math.sin(this.t * 0.5) * 0.04;
    this.body.position.y = Math.abs(Math.cos(this.t)) * 0.1 * go - nod * 0.05;
    this.body.rotation.x = go * 0.14;
    this.body.scale.set(1 - this.stretch * 0.5, 1 + this.stretch, 1 - this.stretch * 0.5);
  }
}

/** An auto-rickshaw, painted the way owners paint them. */
export class Rickshaw {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  private wheels: THREE.Mesh[] = [];
  constructor() {
    this.root.add(this.body);
    joint(this.body, 0, 0, 0, (k) => {
      k.block(1.5, 0.75, 1.5, INK.marigold, { y: 0.34, z: -0.5 }).block(1.2, 0.8, 0.5, INK.marigold, { y: 0.34, z: 0.95 }).block(0.9, 0.35, 0.3, 0xffd873, { y: 0.4, z: 1.25 });
      k.block(1.54, 0.16, 1.54, INK.parrot, { y: 0.62, z: -0.5 }).block(1.24, 0.14, 0.54, INK.rani, { y: 0.66, z: 0.95 });
      k.block(1.4, 0.12, 0.9, 0x4b2a5a, { y: 0.24, z: 0.35 }).block(1.3, 0.2, 0.55, INK.rani, { y: 0.95, z: -0.55 }).block(1.3, 0.55, 0.16, INK.rani, { y: 1.05, z: -0.85 });
      for (const x of [0.66, -0.66]) { k.block(0.08, 1.15, 0.08, INK.dark, { x, y: 1, z: 0.9 }).block(0.08, 1.05, 0.08, INK.dark, { x, y: 1, z: -1.1 }); }
      k.block(1.62, 0.14, 2.3, 0x5a4690, { y: 2.08, z: -0.1 }).block(1.4, 0.16, 1.9, 0x6e58a8, { y: 2.2, z: -0.1 });
      for (let i = 0; i < 6; i++) k.ball(0.09, [INK.rani, INK.peacock, INK.marigold][i % 3], { x: -0.65 + i * 0.26, y: 2.06, z: 1.08, glow: 0.7 }, 0);
      k.ball(0.17, 0xfff2b0, { y: 0.72, z: 1.42, glow: 1 }).block(0.2, 0.14, 0.06, 0xff4a4a, { x: 0.55, y: 0.75, z: -1.27, glow: 0.9 }).block(0.2, 0.14, 0.06, 0xff4a4a, { x: -0.55, y: 0.75, z: -1.27, glow: 0.9 });
    });
    const words = board(256, 80, (c, w, h) => { c.fillStyle = hex(INK.teal); c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 46px "Anek Latin Variable", sans-serif'; c.fillText('HORN OK PLEASE', w / 2, h * 0.56, w - 16); });
    const plate = picture(1.3, 0.4, words.map, 0.6);
    plate.position.set(0, 1.28, -1.28);
    plate.rotation.y = Math.PI;
    this.body.add(plate);
    const wheel = (k: Kit) => { k.rod(0.3, 0.16, 0x33264f, { rz: Math.PI / 2 }, 10).rod(0.14, 0.18, INK.cream, { rz: Math.PI / 2 }, 6); };
    this.wheels = [joint(this.root, 0.66, 0.3, -0.75, wheel), joint(this.root, -0.66, 0.3, -0.75, wheel), joint(this.root, 0, 0.3, 1.15, wheel)];
  }
  update(dt: number, speed: number, steer: number, t: number) {
    this.wheels.forEach((w) => { w.rotation.x += (speed * dt) / 0.3; });
    this.wheels[2].rotation.y = steer * 0.5;
    this.body.rotation.z += (steer * 0.12 * Math.min(1, speed / 10) - this.body.rotation.z) * Math.min(1, dt * 6);
    this.body.position.y = Math.sin(t * 34) * 0.018 + Math.sin(t * 9) * 0.02 * Math.min(1, speed / 8);
  }
}

export class Dog {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private legs: THREE.Mesh[] = [];
  private tail: THREE.Mesh;
  private head: THREE.Mesh;
  private t = 0;
  joy = 0;
  constructor() {
    this.root.add(this.body);
    joint(this.body, 0, 0, 0, (k) => { k.box(0.42, 0.4, 0.86, 0xe09a4a, { y: 0.55 }).box(0.44, 0.2, 0.4, INK.cream, { y: 0.42, z: 0.16 }).box(0.46, 0.12, 0.12, INK.peacock, { y: 0.72, z: 0.42 }); });
    this.head = joint(this.body, 0, 0.82, 0.52, (k) => { k.box(0.44, 0.4, 0.4, 0xe09a4a, { y: 0.1 }).box(0.24, 0.18, 0.24, INK.cream, { y: 0.02, z: 0.28 }).box(0.11, 0.08, 0.06, 0x1a1024, { y: 0.09, z: 0.41 }).box(0.13, 0.26, 0.1, 0x9a5a2a, { x: 0.22, y: 0.32, rz: -0.25 }).box(0.13, 0.26, 0.1, 0x9a5a2a, { x: -0.22, y: 0.32, rz: 0.25 }).box(0.07, 0.08, 0.03, 0x1a1024, { x: 0.11, y: 0.17, z: 0.21 }).box(0.07, 0.08, 0.03, 0x1a1024, { x: -0.11, y: 0.17, z: 0.21 }); });
    this.tail = joint(this.body, 0, 0.72, -0.42, (k) => { k.box(0.1, 0.1, 0.42, 0x9a5a2a, { z: -0.18, y: 0.08, rx: 0.6 }); });
    for (const [x, z] of [[0.15, 0.3], [-0.15, 0.3], [0.15, -0.3], [-0.15, -0.3]]) this.legs.push(joint(this.body, x, 0.38, z, (k) => { k.box(0.13, 0.4, 0.14, 0xcf8638, { y: -0.18 }); }));
  }
  update(dt: number, speed: number) {
    this.t += dt * (4 + speed * 2);
    this.joy = Math.max(0, this.joy - dt);
    const go = Math.min(1, speed / 6);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.t + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.9 * go; });
    this.tail.rotation.y = Math.sin(this.t * (this.joy ? 5 : 2.4)) * 0.7;
    this.head.rotation.z = go < 0.1 ? Math.sin(this.t * 0.4) * 0.16 : 0;
    this.body.position.y = Math.abs(Math.sin(this.t)) * 0.1 * go + (this.joy ? Math.abs(Math.sin(this.joy * 9)) * 0.5 : 0);
  }
}

/** Waits on site with a bare head until somebody brings a helmet. */
export class Worker {
  readonly root = new THREE.Group();
  readonly helmet: THREE.Mesh;
  private arm: THREE.Mesh;
  constructor() {
    joint(this.root, 0, 0, 0, (k) => {
      k.block(0.22, 0.6, 0.26, 0x3c3f7a, { x: 0.17 }).block(0.22, 0.6, 0.26, 0x3c3f7a, { x: -0.17 }).cyl(0.32, 0.38, 0.72, 0xff7a1a, { y: 0.58 }, 7).box(0.7, 0.1, 0.5, 0xf6ff8a, { y: 0.84, glow: 0.5 }).box(0.7, 0.1, 0.5, 0xf6ff8a, { y: 1.08, glow: 0.5 });
      k.box(0.56, 0.5, 0.5, 0xa8693f, { y: 1.62 }).box(0.6, 0.18, 0.54, 0x1f1420, { y: 1.9 }).box(0.3, 0.07, 0.06, 0x1f1420, { y: 1.52, z: 0.27 }).box(0.08, 0.1, 0.03, 0x1a1024, { x: 0.13, y: 1.68, z: 0.26 }).box(0.08, 0.1, 0.03, 0x1a1024, { x: -0.13, y: 1.68, z: 0.26 }).block(0.17, 0.56, 0.2, 0xff7a1a, { x: -0.44, y: 0.7 });
    });
    this.arm = joint(this.root, 0.44, 1.24, 0, (k) => { k.box(0.17, 0.56, 0.2, 0xff7a1a, { y: 0.24 }).box(0.16, 0.14, 0.18, 0xa8693f, { y: 0.58 }); });
    this.helmet = helmet();
    this.helmet.position.y = 1.86;
    this.helmet.visible = false;
    this.root.add(this.helmet);
  }
  update(t: number) { this.arm.rotation.z = this.helmet.visible ? -2.9 + Math.sin(t * 2) * 0.05 : -0.3 + Math.sin(t * 7) * 0.4; }
}

export function helmet() {
  const k = new Kit();
  k.dome(0.4, 0xffd21a, { glow: 0.35 }).cyl(0.5, 0.52, 0.07, 0xffd21a, { y: -0.03, z: 0.06, glow: 0.35 }, 10).box(0.1, 0.1, 0.7, 0xfff0a0, { y: 0.36, glow: 0.35 });
  return k.mesh();
}

/** The robot has a face that is a screen. */
export class Robot {
  readonly root = new THREE.Group();
  private head = new THREE.Group();
  private face = board(64, 48, () => undefined);
  private arms: THREE.Mesh[];
  private last = '';
  talk = 0;
  constructor() {
    joint(this.root, 0, 0, 0, (k) => {
      k.cyl(0.75, 0.9, 0.5, 0x6b5fa8, {}, 8).cyl(0.62, 0.72, 1.3, INK.peacock, { y: 0.5 }, 8).box(0.7, 0.5, 0.1, 0x174a5a, { y: 1.25, z: 0.6 });
      for (let i = 0; i < 6; i++) k.box(0.14, 0.12, 0.06, [INK.rani, INK.marigold, INK.parrot][i % 3], { x: -0.2 + (i % 3) * 0.2, y: 1.35 - Math.floor(i / 3) * 0.2, z: 0.67, glow: 1 });
    });
    this.head.position.y = 2.15;
    this.root.add(this.head);
    joint(this.head, 0, 0, 0, (k) => { k.box(1.3, 0.95, 0.9, 0xd9e6f2, { y: 0.45 }).rod(0.04, 0.5, 0xd9e6f2, { y: 1.15 }).ball(0.13, INK.rani, { y: 1.45, glow: 1 }).rod(0.2, 0.2, INK.rani, { x: 0.72, y: 0.45, rz: Math.PI / 2 }, 8).rod(0.2, 0.2, INK.rani, { x: -0.72, y: 0.45, rz: Math.PI / 2 }, 8); });
    const f = picture(1.1, 0.75, this.face.map, 1);
    f.position.set(0, 0.45, 0.46);
    this.head.add(f);
    const arm = (k: Kit) => { k.box(0.18, 0.8, 0.18, 0x9fb6cc, { y: -0.35 }).ball(0.2, INK.marigold, { y: -0.8 }); };
    this.arms = [joint(this.root, 0.85, 1.6, 0, arm), joint(this.root, -0.85, 1.6, 0, arm)];
  }
  update(t: number, dt: number) {
    this.talk = Math.max(0, this.talk - dt);
    const mouth = this.talk ? Math.floor(t * 9) % 3 : 0;
    const blink = t % 4 < 0.14 ? 1 : 0;
    const key = `${mouth}${blink}`;
    if (key !== this.last) {
      this.last = key;
      this.face.redraw((c, w, h) => {
        c.fillStyle = '#0d2b38';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#ffe27a';
        for (const x of [16, 40]) c.fillRect(x, blink ? 18 : 12, 9, blink ? 3 : 13);
        c.fillRect(20, 34 - mouth * 2, 25, 3 + mouth * 4);
      });
    }
    this.head.rotation.z = Math.sin(t * 1.3) * 0.08;
    this.head.position.y = 2.15 + Math.sin(t * 2.2) * 0.05;
    this.arms[0].rotation.z = 0.25 + (this.talk ? Math.sin(t * 8) * 0.5 + 0.6 : 0);
    this.arms[1].rotation.z = -0.25;
  }
}

/** A reusable booster, white with a grid-fin crown. */
export class Rocket {
  readonly root = new THREE.Group();
  readonly flame: THREE.Mesh;
  private legs: THREE.Mesh[] = [];
  open = 1;
  constructor() {
    joint(this.root, 0, 0, 0, (k) => {
      k.cyl(0.62, 0.62, 6.6, 0xf4f0ff, { y: 0.9 }, 12).cyl(0.64, 0.64, 0.7, 0x43336b, { y: 6.1 }, 12).cyl(0.64, 0.64, 0.22, INK.rani, { y: 5.2 }, 12).cyl(0.64, 0.64, 0.22, INK.marigold, { y: 4.9 }, 12).cyl(0.64, 0.64, 0.22, INK.peacock, { y: 4.6 }, 12).cyl(0.4, 0.55, 0.5, 0x564488, { y: 0.45 }, 10);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; k.box(0.62, 0.1, 0.5, 0x6b5fa8, { x: Math.cos(a) * 0.9, z: Math.sin(a) * 0.9, y: 6.9, ry: -a }); }
    });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      g.rotation.y = (i / 4) * TAU;
      this.root.add(g);
      this.legs.push(joint(g, 0, 1.5, 0.6, (k) => { k.box(0.16, 2.1, 0.12, 0x43336b, { y: -0.95, z: 0 }).box(0.5, 0.1, 0.4, 0x43336b, { y: -1.98 }); }));
    }
    const k = new Kit();
    k.cyl(0.42, 0.02, 1, 0xffb000, { y: -1, glow: 1 }, 8).cyl(0.24, 0.01, 0.66, 0xffffff, { y: -0.66, glow: 1 }, 8);
    this.flame = k.mesh(plain());
    this.flame.position.y = 0.5;
    this.flame.visible = false;
    this.root.add(this.flame);
  }
  update(t: number, burn: number) {
    this.legs.forEach((l) => { l.rotation.x = -0.62 * this.open; });
    this.flame.visible = burn > 0.02;
    const f = burn * (2.6 + Math.sin(t * 60) * 0.5);
    this.flame.scale.set(0.8 + burn * 0.5, Math.max(0.05, f), 0.8 + burn * 0.5);
  }
}

/** One of the six cars that learn the circuit. Its nose points along +z. */
export function racer(color: number, trim: number) {
  const k = new Kit();
  k.box(0.5, 0.2, 1.05, color, { y: 0.24 }).box(0.26, 0.14, 0.5, color, { y: 0.2, z: 0.62 }).box(0.72, 0.06, 0.18, trim, { y: 0.16, z: 0.8 });
  k.box(0.74, 0.06, 0.2, trim, { y: 0.52, z: -0.56 }).box(0.06, 0.24, 0.16, trim, { x: 0.3, y: 0.4, z: -0.54 }).box(0.06, 0.24, 0.16, trim, { x: -0.3, y: 0.4, z: -0.54 });
  k.ball(0.17, INK.cream, { y: 0.44, z: 0, glow: 0.5 }, 0).box(0.18, 0.07, 0.05, 0x1a1024, { y: 0.45, z: 0.15 });
  for (const [x, z] of [[0.36, 0.42], [-0.36, 0.42], [0.36, -0.4], [-0.36, -0.4]]) k.rod(0.18, 0.18, 0x33264f, { x, y: 0.18, z, rz: Math.PI / 2 }, 8);
  return k.mesh();
}

/** The parrot on the tea stall. She has a lot to say and, at first, no idea how. */
export class Polly {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private jaw: THREE.Mesh;
  private wings: THREE.Mesh[];
  private tail: THREE.Mesh;
  joy = 0;
  talk = 0;
  constructor() {
    this.root.add(this.body);
    const egg = (k: Kit, r: number, color: number, sx: number, sy: number, sz: number, y: number, z = 0) => k.add(new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(0, y, z), color);
    joint(this.body, 0, 0, 0, (k) => {
      egg(k, 0.42, INK.parrot, 1, 1.35, 0.95, 0.62);
      egg(k, 0.34, 0xc4ee7a, 0.9, 1.2, 0.8, 0.6, 0.16);
      for (const x of [0.16, -0.16]) k.box(0.16, 0.1, 0.3, 0xff8a3a, { x, y: 0.05, z: 0.08 });
    });
    this.tail = joint(this.body, 0, 0.42, -0.3, (k) => { [INK.red, INK.marigold, INK.peacock].forEach((c, i) => k.box(0.17, 0.07, 0.95 - i * 0.12, c, { x: (i - 1) * 0.16, z: -0.42, ry: (1 - i) * 0.14 })); });
    this.head.position.set(0, 1.18, 0.04);
    this.body.add(this.head);
    joint(this.head, 0, 0, 0, (k) => {
      k.ball(0.36, INK.parrot, { y: 0.14 }, 2);
      for (const x of [0.23, -0.23]) k.ball(0.15, INK.white, { x, y: 0.2, z: 0.2, glow: 0.4 }, 1).ball(0.075, 0x1a1024, { x: x * 1.18, y: 0.21, z: 0.33 }, 0);
      // the hook: two pieces, the lower one turned down
      k.box(0.24, 0.2, 0.26, INK.marigold, { y: 0.1, z: 0.42, glow: 0.3 }).box(0.17, 0.24, 0.13, INK.marigold, { y: 0, z: 0.55, rx: 0.35, glow: 0.3 });
      [INK.red, INK.marigold, INK.rani].forEach((c, i) => k.box(0.08, 0.34 - i * 0.05, 0.08, c, { y: 0.55 - i * 0.05, z: 0.04 - i * 0.13, rx: -0.3 - i * 0.35, glow: 0.3 }));
    });
    this.jaw = joint(this.head, 0, 0, 0.32, (k) => { k.box(0.17, 0.09, 0.2, 0xd97a1a, { z: 0.08 }); });
    const wing = (side: number) => (k: Kit) => { k.box(0.1, 0.62, 0.5, INK.leaf, { x: side * 0.03, y: -0.26 }).box(0.09, 0.3, 0.42, INK.peacock, { x: side * 0.05, y: -0.52, z: -0.06 }).box(0.08, 0.24, 0.3, INK.rani, { x: side * 0.06, y: -0.72, z: -0.12 }); };
    this.wings = [joint(this.body, 0.4, 0.98, -0.02, wing(1)), joint(this.body, -0.4, 0.98, -0.02, wing(-1))];
  }
  update(t: number, dt: number) {
    this.joy = Math.max(0, this.joy - dt);
    this.talk = Math.max(0, this.talk - dt);
    const flap = this.joy ? 1.25 + Math.sin(t * 24) * 0.75 : 0.1 + Math.sin(t * 1.9) * 0.05;
    this.wings[0].rotation.z = flap;
    this.wings[1].rotation.z = -flap;
    this.body.position.y = this.joy ? Math.abs(Math.sin(this.joy * 6)) * 0.35 : 0;
    this.body.rotation.z = Math.sin(t * 1.5) * 0.06;
    // birds look at things in jumps, not in curves
    const look = Math.floor(t / 1.7);
    this.head.rotation.y += (Math.sin(look * 12.9) * 0.6 * (this.talk ? 0.2 : 1) - this.head.rotation.y) * Math.min(1, dt * 14);
    this.head.rotation.z += (Math.sin(look * 7.3) * 0.32 - this.head.rotation.z) * Math.min(1, dt * 14);
    this.jaw.rotation.x = this.talk ? 0.35 + Math.sin(t * 22) * 0.32 : 0.05;
    this.tail.rotation.x = -0.75 + Math.sin(t * 2.3) * 0.07;
  }
}

/** A folded paper boat with a small light in it. */
export function paperBoat() {
  const k = new Kit();
  // hull: four sloping sides pulled out to a point at both ends
  const hull = new THREE.CylinderGeometry(0.62, 0.3, 0.36, 4).scale(0.62, 1, 1.35);
  k.add(hull, INK.white, { y: 0.16, glow: 0.35 });
  k.add(new THREE.CylinderGeometry(0, 0.4, 0.62, 4).scale(0.4, 1, 1), INK.cream, { y: 0.6, glow: 0.35 });
  k.ball(0.14, 0xffb84a, { y: 0.44, z: 0.5, glow: 1 }, 0);
  return k.mesh();
}

export function duck() {
  const k = new Kit();
  k.ball(0.3, INK.cream, { y: 0.12 }).ball(0.18, 0x2c9a55, { y: 0.44, z: 0.24 }).box(0.13, 0.06, 0.18, INK.marigold, { y: 0.42, z: 0.45 }).box(0.16, 0.1, 0.22, 0x9a5a34, { y: 0.22, z: -0.3, rx: 0.5 });
  return k.mesh();
}
