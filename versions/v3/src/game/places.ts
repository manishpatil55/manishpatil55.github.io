import * as THREE from 'three';
import { board, hex, INK, Kit, paint, picture, plain, sign } from './kit';
import { Dog, duck, helmet, paperBoat, Polly, racer, Rickshaw, Robot, Rocket, Worker } from './actors';
import { CARS, Circuit, HALF, NODES, type School } from './driver';
import { dice, R, stand, type Place, type PlaceId, type Planet } from './planet';

type Board = ReturnType<typeof board>;

/** The pond by the lake's place, and the way the jetty points out of it. */
const POND = { x: -7, z: -6 };
const JETTY = { x: 0.745, z: 0.667, from: 3.7, to: 8.3, half: 0.85, top: 0.06 };
/** The water's surface, measured from the planet's radius. */
const WATER = -0.5;

export class Props {
  readonly group = new THREE.Group();
  readonly dog = new Dog();
  readonly rickshaw = new Rickshaw();
  readonly worker = new Worker();
  readonly robot = new Robot();
  readonly rocket = new Rocket();
  readonly helmets: THREE.Mesh[] = [];
  readonly speakers: THREE.Mesh[] = [];
  readonly pages: THREE.Group[] = [];
  readonly summary = new THREE.Group();
  readonly scan: THREE.Mesh;
  readonly cover: Board;
  readonly coverMesh: THREE.Mesh;
  readonly easel: Board;
  readonly arcade: Board;
  readonly cinema: Board;
  readonly cinemaMesh: THREE.Mesh;
  readonly polly = new Polly();
  readonly circuit = new Circuit();
  readonly timing: Board;
  readonly smoke: THREE.InstancedMesh;
  private cars: THREE.Mesh[] = [];
  private slid = new Array<number>(CARS).fill(0);
  private shown = '';
  private sky: THREE.InstancedMesh | null = null;
  private boats: { mesh: THREE.Mesh; age: number; ring: number }[] = [];
  private floats: { mesh: THREE.Mesh; ring: number; turn: number; speed: number; lift: number }[] = [];
  private sailed = 0;

  constructor(readonly planet: Planet) {
    const k = new Kit();
    const p = planet.places;
    const put = (place: Place, x: number, z: number, ry = 0, y = 0) => { k.base.copy(planet.at(place, x, z, ry, y)); return k; };
    const hang = (o: THREE.Object3D, place: Place, x: number, y: number, z: number, ry = 0) => { o.applyMatrix4(planet.at(place, x, z, ry, y)); this.group.add(o); return o; };
    const wall = (place: Place, x: number, z: number, r: number) => planet.block(place, x, z, r);
    const label = (place: Place, text: string, x: number, y: number, z: number, w: number, ry = 0, ink = '#ffd873', back = hex(INK.dark)) => hang(picture(w, w * 0.28, sign(text, ink, back).map, 0.9), place, x, y, z, ry);
    const lampRow = (place: Place, from: [number, number, number], to: [number, number, number], n: number, sag: number) => {
      for (let i = 0; i <= n; i++) {
        const t = i / n, y = from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * sag;
        put(place, from[0] + (to[0] - from[0]) * t, from[2] + (to[2] - from[2]) * t, 0, y).ball(0.13, [INK.marigold, INK.rani, INK.peacock, INK.parrot][i % 4], { glow: 1 }, 0);
      }
    };

    // home: the résumé, three computers and the rickshaw
    {
      const h = p.home;
      put(h, 0, 0).floor(6.6, 0xe0a04a, 0.04).floor(6.1, 0x9a4a62, 0.07).floor(3.4, 0xc26a5a, 0.1).floor(2.9, 0x9a4a62, 0.13);
      put(h, 0, -3.6).block(0.2, 3.9, 0.2, INK.wood, { x: 1.5 }).block(0.2, 3.9, 0.2, INK.wood, { x: -1.5 }).block(3.6, 0.22, 0.5, INK.rani, { y: 3.85 }).block(3.9, 0.12, 0.8, INK.marigold, { y: 4.06 });
      wall(h, 0, -3.6, 1.7);
      const paper = board(200, 256, (c, w, H) => {
        c.fillStyle = '#fff8e8'; c.fillRect(0, 0, w, H);
        c.fillStyle = '#2a1f3d'; c.font = '800 44px "Anek Latin Variable", sans-serif'; c.fillText('Résumé', 18, 54);
        c.fillStyle = '#ff3d7f'; c.fillRect(18, 68, 120, 7);
        c.fillStyle = '#8f8aa6'; for (let i = 0; i < 9; i++) c.fillRect(18, 94 + i * 17, [160, 140, 164, 90, 150, 164, 130, 158, 70][i], 7);
      });
      hang(picture(2.6, 3.3, paper.map, 0.7), h, 0, 2.15, -3.56);
      const machine = (x: number, z: number, ry: number, build: () => void, screen: Board, w: number, H: number, sx: number, sy: number, sz: number) => {
        put(h, x, z, ry).block(1.9, 0.14, 1.1, INK.wood, { y: 0.95 }).block(0.12, 0.95, 0.9, INK.wood, { x: 0.8 }).block(0.12, 0.95, 0.9, INK.wood, { x: -0.8 });
        build();
        const s = picture(w, H, screen.map, 1);
        s.position.set(sx, sy, sz);
        const g = new THREE.Group();
        g.add(s);
        hang(g, h, x, 0, z, ry);
        wall(h, x, z, 1);
      };
      const face = board(64, 52, (c, w, H) => { c.fillStyle = '#e8efe2'; c.fillRect(0, 0, w, H); c.strokeStyle = '#1a1024'; c.lineWidth = 3; c.strokeRect(18, 8, 28, 32); c.beginPath(); c.moveTo(27, 16); c.lineTo(27, 22); c.moveTo(38, 16); c.lineTo(38, 22); c.moveTo(25, 28); c.quadraticCurveTo(32, 35, 40, 28); c.stroke(); });
      machine(-5.1, -0.8, 1.1, () => k.block(1, 1.3, 0.9, 0xe9dcc0, { y: 1.09 }).block(0.4, 0.06, 0.04, 0x6b5f50, { y: 1.3, x: 0.15, z: 0.46 }), face, 0.74, 0.6, 0, 1.98, 0.47);
      const flag = board(64, 48, (c, w, H) => { c.fillStyle = '#008080'; c.fillRect(0, 0, w, H); (['#f0452f', '#3fbf5f', '#4a8cff', '#ffcf2a'] as const).forEach((f, i) => { c.fillStyle = f; c.fillRect(17 + (i % 2) * 16, 9 + Math.floor(i / 2) * 14, 14, 12); }); c.fillStyle = '#c0c0c0'; c.fillRect(0, 41, w, 7); });
      machine(-4.2, -3.6, 0.65, () => k.block(1.5, 0.3, 0.9, 0xcfc8b8, { y: 1.09 }).block(1.2, 1, 0.8, 0xdcd5c5, { y: 1.39 }), flag, 1, 0.76, 0, 1.9, 0.42);
      const shell = board(64, 48, (c, w, H) => { c.fillStyle = '#14122b'; c.fillRect(0, 0, w, H); c.fillStyle = '#ffb000'; c.font = '700 20px "JetBrains Mono Variable", monospace'; c.fillText('~$ _', 6, 20); c.fillStyle = '#39c7d9'; c.fillRect(6, 28, 34, 4); c.fillRect(6, 36, 22, 4); });
      machine(-5.4, 2.1, 1.55, () => k.block(1.3, 0.95, 0.12, 0x43336b, { y: 1.2 }).block(0.3, 0.12, 0.3, 0x43336b, { y: 1.09 }).block(0.4, 1, 0.9, 0x564488, { x: 0.95, y: 0 }), shell, 1.14, 0.8, 0, 1.68, 0.08);
      hang(this.rickshaw.root, h, 5, 0, 1.4, -0.5);
    }

    // radio: a boombox as big as a house, under a mast
    {
      const r = p.radio;
      put(r, 0, -4).block(8.4, 3.6, 1.8, 0xe23a72, { y: 0.4 }).block(8.8, 0.3, 2, INK.marigold, { y: 0.2 }).block(8.8, 0.3, 2, INK.marigold, { y: 4 }).block(5.6, 0.24, 0.3, 0x4b2a5a, { y: 5.1 }).block(0.24, 1, 0.3, 0x4b2a5a, { y: 4.2, x: 2.7 }).block(0.24, 1, 0.3, 0x4b2a5a, { y: 4.2, x: -2.7 });
      for (const x of [2.7, -2.7]) k.rod(1.35, 0.2, 0x43336b, { x, y: 2.1, z: 0.92, rx: Math.PI / 2 }, 16).ring(1.35, 0.12, INK.marigold, { x, y: 2.1, z: 1 });
      for (let i = 0; i < 5; i++) k.box(0.32, 0.22, 0.2, [INK.peacock, INK.parrot, INK.marigold, INK.cream, INK.red][i], { x: -0.9 + i * 0.45, y: 3.72, z: 0.92, glow: 0.8 });
      wall(r, -2.6, -4, 1.7); wall(r, 0, -4, 1.7); wall(r, 2.6, -4, 1.7);
      for (const x of [2.7, -2.7]) {
        const cone = new Kit();
        cone.rod(1.05, 0.16, INK.peacock, { rx: Math.PI / 2 }, 16).rod(0.5, 0.24, 0xffd873, { rx: Math.PI / 2, glow: 0.5 }, 12).rod(0.2, 0.32, INK.dark, { rx: Math.PI / 2 }, 10);
        const m = cone.mesh();
        m.position.set(x, 2.1, 1.05);
        const g = new THREE.Group();
        g.add(m);
        hang(g, r, 0, 0, -4);
        this.speakers.push(m);
      }
      put(r, 6.6, -5.2);
      for (let i = 0; i < 7; i++) { const w = 1.5 - i * 0.19; k.box(w, 0.1, 0.1, i % 2 ? INK.white : INK.red, { y: 1.3 * (i + 1), z: w / 2 }).box(w, 0.1, 0.1, i % 2 ? INK.white : INK.red, { y: 1.3 * (i + 1), z: -w / 2 }).box(0.1, 0.1, w, i % 2 ? INK.white : INK.red, { y: 1.3 * (i + 1), x: w / 2 }).box(0.1, 0.1, w, i % 2 ? INK.white : INK.red, { y: 1.3 * (i + 1), x: -w / 2 }); }
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(0.12, 9.6, 0.12, INK.red, { x: x * 0.44, z: z * 0.44, y: 4.7, rz: x * 0.075, rx: -z * 0.075 });
      k.ball(0.3, 0xff4a4a, { y: 9.9, glow: 1 }, 0);
      wall(r, 6.6, -5.2, 1);
      this.cover = board(160, 160, (c, w, H) => idleCover(c, w, H));
      this.coverMesh = picture(2.35, 2.35, this.cover.map, 1);
      hang(this.coverMesh, r, 0, 2.15, -3.05);
    }

    // helmet: a building going up, a crane, and one bare head
    {
      const s = p.helmet;
      put(s, 0, -4.6).block(7, 0.3, 4, 0xa79fb8);
      for (const x of [-3.2, 0, 3.2]) for (const z of [-1.7, 1.7]) k.block(0.36, 6.4, 0.36, 0xb8b0c8, { x, z });
      for (const y of [2.2, 4.4]) k.block(7.2, 0.26, 4.2, 0xc9c2d6, { y });
      k.block(2.4, 1.2, 0.24, 0xd9643a, { x: -1.7, y: 0.3, z: 1.6 }).block(2.6, 1.5, 0.24, 0xd9643a, { x: 1.7, y: 2.46, z: 1.6 });
      for (let i = 0; i < 4; i++) k.block(0.09, 6.9, 0.09, INK.marigold, { x: -3.8 + i * 2.5, z: 2.35 });
      for (const y of [1.6, 3.6, 5.6]) k.block(7.8, 0.09, 0.09, INK.marigold, { y, z: 2.35 });
      wall(s, -2.4, -4.6, 2.3); wall(s, 0, -4.6, 2.3); wall(s, 2.4, -4.6, 2.3);
      put(s, 6.4, -4.4).block(1.4, 0.4, 1.4, 0x8f8aa6);
      k.block(0.5, 9.4, 0.5, INK.marigold).box(9, 0.4, 0.4, INK.marigold, { y: 9.5, x: -2.6 }).box(1.2, 0.9, 0.8, 0x8f8aa6, { y: 9.3, x: 2 }).box(0.05, 3.2, 0.05, INK.cream, { y: 7.8, x: -5.6 }).box(1, 0.5, 0.5, 0xd9643a, { y: 6, x: -5.6 }).block(0.9, 0.9, 0.9, INK.peacock, { y: 8.4, z: 0.4 });
      wall(s, 6.4, -4.4, 0.9);
      for (const [x, z] of [[-4.6, 1], [-3.4, 2.6], [4.6, 1.4]]) put(s, x, z).block(0.6, 0.06, 0.6, INK.dark).cyl(0.05, 0.24, 0.75, 0xff7a1a, {}, 8).cyl(0.13, 0.18, 0.16, INK.white, { y: 0.3 }, 8);
      put(s, 4.7, -0.6, -0.5).block(2.2, 0.9, 0.7, INK.wood).block(2.2, 0.9, 0.12, INK.wood, { y: 0.9, z: -0.3 });
      wall(s, 4.7, -0.6, 1);
      for (let i = 0; i < 3; i++) {
        const m = helmet();
        m.position.set(-0.7 + i * 0.7, 0.98, 0);
        const g = new THREE.Group();
        g.add(m);
        hang(g, s, 4.7, 0, -0.6, -0.5);
        this.helmets.push(m);
      }
      hang(this.worker.root, s, -2.2, 0.05, 0.6, 0.35);
      wall(s, -2.2, 0.6, 0.6);
    }

    // dog: a kennel, a bowl and a fence
    {
      const d = p.dog;
      put(d, -3.4, -3.2, 0.5).block(2.1, 1.4, 2, 0x39a9d9).box(1.7, 0.14, 2.4, INK.red, { x: 0.6, y: 1.85, rz: -0.72 }).box(1.7, 0.14, 2.4, INK.red, { x: -0.6, y: 1.85, rz: 0.72 }).block(0.9, 1, 0.1, 0x33264f, { z: 1.0 });
      wall(d, -3.4, -3.2, 1.4);
      hang(picture(1.15, 0.32, sign('Moti', '#fff0cf', hex(INK.wood)).map, 0.6), d, -3.4 + Math.sin(0.5) * 1.09, 1.28, -3.2 + Math.cos(0.5) * 1.09, 0.5);
      put(d, 2.6, -2.6).cyl(0.5, 0.6, 0.28, INK.rani, {}, 10).cyl(0.4, 0.4, 0.05, 0x9a5a34, { y: 0.27 }, 10);
      put(d, 1.4, 1.6, 0.6).box(0.7, 0.14, 0.14, INK.cream, { y: 0.1 }).ball(0.13, INK.cream, { x: 0.36, y: 0.12, z: 0.08 }, 0).ball(0.13, INK.cream, { x: -0.36, y: 0.12, z: 0.08 }, 0);
      for (let i = 0; i < 17; i++) { const a = -2.5 + i * 0.21 + Math.PI * 1.5; const x = Math.cos(a) * 6.4, z = Math.sin(a) * 6.4; put(d, x, z, Math.atan2(x, z)).block(0.18, 1, 0.12, INK.white, { x: 0.45 }).block(0.18, 1, 0.12, INK.white, { x: -0.45 }).block(1.5, 0.14, 0.08, INK.white, { y: 0.35 }).block(1.5, 0.14, 0.08, INK.white, { y: 0.7 }); }
      this.dog.root.applyMatrix4(planet.at(d, 0, -1));
      this.group.add(this.dog.root);
    }

    // market: a street with a tea stall, always lit
    {
      const m = p.market;
      const tints = [0xff8fb0, 0x7fdbe6, 0xffcf6a, 0xa8e08a, 0xc9b3ff];
      const r = dice(3);
      // gaps are left where the roads to the arcade and the cinema leave
      [-0.42, 0.2, 1.5, 2.02, 2.54, 3.62].forEach((a, i) => {
        const x = Math.cos(a) * 6.3, z = -Math.sin(a) * 6.3 - 0.6;
        const h = 2.2 + r() * 2.4, w = 2.3 + r() * 0.8;
        put(m, x, z, Math.atan2(-x, -z)).block(w, h, 2.1, tints[i % 5]).block(w + 0.3, 0.2, 2.4, INK.cream, { y: h });
        for (let f = 0; f < Math.floor(h / 1.5); f++) for (const s of [-0.55, 0.55]) k.block(0.5, 0.55, 0.08, 0xffd873, { x: s, y: 0.75 + f * 1.4, z: 1.03, glow: 1 });
        k.block(w, 0.1, 0.8, [INK.rani, INK.teal, INK.marigold][i % 3], { y: 1.45, z: 1.35, rx: 0.3 });
        wall(m, x, z, 1.6);
      });
      put(m, 0, -1.4).block(2.4, 0.95, 1.1, INK.teal).block(2.6, 0.1, 1.3, INK.cream, { y: 0.95 }).block(0.1, 2.3, 0.1, INK.wood, { x: 1.15, z: -0.5 }).block(0.1, 2.3, 0.1, INK.wood, { x: -1.15, z: -0.5 }).block(0.1, 2.3, 0.1, INK.wood, { x: 1.15, z: 0.5 }).block(0.1, 2.3, 0.1, INK.wood, { x: -1.15, z: 0.5 }).block(2.9, 0.16, 1.7, INK.rani, { y: 2.3 });
      k.cyl(0.24, 0.3, 0.4, 0xc8c2d8, { y: 1.05, x: -0.6 }, 9);
      for (let i = 0; i < 4; i++) k.cyl(0.1, 0.07, 0.18, 0xd97a3a, { y: 1.05, x: 0.1 + i * 0.26, z: 0.3 }, 6);
      wall(m, 0, -1.4, 1.4);
      label(m, 'CHAI', 0, 2.75, -0.52, 1.9);
      lampRow(m, [-5.6, 3.4, 1.2], [-1.35, 2.9, -0.5], 7, 0.5); lampRow(m, [1.35, 2.9, -0.5], [5.6, 3.4, 1.2], 7, 0.5);
      // Polly's perch, high enough that she looks over the sign
      put(m, 0, -1.4).block(0.12, 0.62, 0.12, INK.wood, { x: 0.55, y: 2.46 }).block(0.12, 0.62, 0.12, INK.wood, { x: -0.55, y: 2.46 }).box(1.5, 0.12, 0.14, INK.wood, { y: 3.08 }).cyl(0.17, 0.12, 0.16, INK.peacock, { x: 0.62, y: 3.12 }, 7);
      hang(this.polly.root, m, 0, 3.12, -1.4);
      // stools and a crate of mangoes
      for (const [x, z] of [[-2, 0.9], [2.1, 0.7]]) { put(m, x, z).cyl(0.32, 0.26, 0.5, x < 0 ? INK.rani : INK.peacock, {}, 8); wall(m, x, z, 0.35); }
      put(m, 2.9, -0.5, 0.4).block(0.9, 0.5, 0.7, INK.wood);
      for (let i = 0; i < 5; i++) k.ball(0.17, 0xffb000, { x: -0.28 + (i % 3) * 0.28, y: 0.56, z: i < 3 ? 0.12 : -0.14, glow: 0.3 }, 0);
      wall(m, 2.9, -0.5, 0.6);
    }

    // track: a small circuit where six cars teach themselves to drive
    {
      const c = p.track, road = this.circuit.at;
      // a strip that hugs the ground, between two distances from the middle of the road
      const strip = (color: number, inner: number, outer: number, lift: number, pick: (i: number) => boolean, glow: number) => {
        const v: number[] = [];
        const edge = (i: number, off: number) => { const n = road[(i + NODES) % NODES], d = c.dir(n.x - n.hz * off, n.z + n.hx * off); return d.multiplyScalar(R + lift); };
        for (let i = 0; i < NODES; i++) {
          if (!pick(i)) continue;
          const [e, f, g, h] = [edge(i, inner), edge(i, outer), edge(i + 1, inner), edge(i + 1, outer)];
          [e, f, g, g, f, h].forEach((q) => v.push(q.x, q.y, q.z));
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
        g.computeVertexNormals();
        k.base.identity();
        k.add(g, color, { glow });
      };
      strip(0x57506f, -HALF, HALF, 0.07, () => true, -1);
      const corner = (i: number) => road[i].bend > 0.17;
      for (const s of [1, -1]) {
        strip(INK.red, s * HALF, s * (HALF + 0.24), 0.1, (i) => corner(i) && i % 6 < 3, 0.25);
        strip(INK.white, s * HALF, s * (HALF + 0.24), 0.1, (i) => corner(i) && i % 6 >= 3, 0.25);
      }
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const a = -HALF + i * (HALF / 3); strip((i + j) % 2 ? INK.white : 0x1a1024, a, a + HALF / 3, 0.11, (n) => n === (NODES - 1 + j) % NODES, 0.3); }

      const line = road[0], along = Math.atan2(line.hx, line.hz), post = HALF + 0.55;
      put(c, line.x, line.z, along).block(0.2, 3.1, 0.2, INK.cream, { x: post }).block(0.2, 3.1, 0.2, INK.cream, { x: -post }).block(post * 2 + 0.5, 0.18, 0.4, INK.rani, { y: 3.85 });
      for (let i = 0; i < 5; i++) k.ball(0.12, i < 3 ? 0xff4a4a : INK.parrot, { x: -0.72 + i * 0.36, y: 4.14, glow: 1 }, 0);
      const flag = sign('START', '#1a1024', '#ffd873', 192, 56);
      for (const back of [0, 1]) hang(picture(post * 2 + 0.3, 0.86, flag.map, 0.9), c, line.x - line.hx * (back ? 0.12 : -0.12), 3.4, line.z - line.hz * (back ? 0.12 : -0.12), along + back * Math.PI);
      for (const s of [1, -1]) wall(c, line.x + line.hz * post * s, line.z - line.hx * post * s, 0.25);

      // tyres wait on the outside of every corner, where they will be needed
      road.forEach((n, i) => {
        if (i % 9 || n.bend < 0.24) return;
        const q = road[(i + 4) % NODES], out = Math.sign(n.hx * q.hz - n.hz * q.hx) * -(HALF + 0.75), x = n.x - n.hz * out, z = n.z + n.hx * out;
        // none on the roads that cross the circuit
        const d = c.dir(x, z);
        if (planet.roads.some(([a, b, n]) => d.angleTo(a) < a.angleTo(b) && d.angleTo(b) < a.angleTo(b) && Math.abs(d.dot(n)) * R < 2)) return;
        put(c, x, z);
        for (let j = 0; j < 2; j++) k.cyl(0.34, 0.34, 0.26, j ? INK.white : 0x3a2f5c, { y: j * 0.27 }, 9);
        wall(c, x, z, 0.36);
      });

      // the button
      put(c, 0, -0.6).block(1.3, 0.85, 0.8, INK.teal).box(1.4, 0.1, 0.95, INK.cream, { y: 0.92, rx: 0.22 }).cyl(0.34, 0.38, 0.1, 0x43336b, { y: 0.94 }, 12).cyl(0.27, 0.29, 0.16, INK.red, { y: 1.02, glow: 0.9 }, 12);
      wall(c, 0, -0.6, 0.7);

      // the timing screen shows what the cars know
      const bx = 2.2, bz = -8.5, turn = -0.2;
      put(c, bx, bz, turn).block(0.35, 2, 0.35, 0x6b5fa8, { x: 3.6 }).block(0.35, 2, 0.35, 0x6b5fa8, { x: -3.6 }).block(9.3, 4.9, 0.3, 0x43336b, { y: 1.7 }).block(9.7, 0.24, 0.6, INK.marigold, { y: 6.6 });
      for (let i = 0; i < 13; i++) k.ball(0.13, i % 2 ? INK.peacock : 0xffd873, { x: -4.5 + i * 0.75, y: 6.98, glow: 1 }, 0);
      this.timing = board(288, 144, () => undefined);
      hang(picture(8.8, 4.4, this.timing.map, 1), c, bx + Math.sin(turn) * 0.18, 4.15, bz + Math.cos(turn) * 0.18, turn);
      for (const x of [-2.9, 0, 2.9]) wall(c, bx + x * Math.cos(turn), bz - x * Math.sin(turn), 0.8);

      ([[INK.rani, INK.marigold], [INK.peacock, INK.white], [INK.marigold, INK.rani], [INK.parrot, INK.cream], [INK.violet, INK.peacock], [INK.white, INK.red]] as const).forEach(([a, b]) => {
        const m = racer(a, b);
        m.matrixAutoUpdate = false;
        this.group.add(m);
        this.cars.push(m);
      });
    }

    // pill: a capsule that landed here, much too large
    {
      const c = p.pill;
      const cap = (color: number, dir: number) => {
        k.add(new THREE.CylinderGeometry(1.7, 1.7, 2.8, 18, 1).rotateZ(Math.PI / 2).translate(dir * 1.4, 0, 0), color);
        k.add(new THREE.SphereGeometry(1.7, 18, 9).scale(1, 1, 1).translate(dir * 2.8, 0, 0), color);
      };
      k.base.copy(planet.at(c, 0, -3.2, 0.25, 1.35)).multiply(new THREE.Matrix4().makeRotationZ(0.16));
      cap(INK.rani, -1); cap(INK.cream, 1);
      k.add(new THREE.CylinderGeometry(1.76, 1.76, 0.24, 18, 1).rotateZ(Math.PI / 2), INK.marigold);
      put(c, 0, -3.2).floor(5.2, 0x7a4a55, 0.05).floor(4.4, 0x5a3548, 0.09);
      wall(c, -2.6, -3.2, 1.9); wall(c, 0, -3.2, 1.9); wall(c, 2.6, -3.2, 1.9);
      const ring = new Kit();
      ring.add(new THREE.TorusGeometry(2.3, 0.1, 6, 24).rotateY(Math.PI / 2), INK.peacock, { glow: 1 });
      this.scan = ring.mesh();
      this.scan.visible = false;
      const g = new THREE.Group();
      g.add(this.scan);
      hang(g, c, 0, 1.35, -3.2, 0.25);
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4; put(c, Math.cos(a) * 6.2, -2 + Math.sin(a) * 5, a).rod(0.24, 0.7, [INK.peacock, INK.marigold, INK.rani][i % 3], { y: 0.24, rz: Math.PI / 2 }, 8).ball(0.24, INK.white, { y: 0.24, x: 0.35 }).ball(0.24, INK.white, { y: 0.24, x: -0.35 }); }
    }

    // arcade: one very large cabinet
    {
      const a = p.arcade;
      put(a, 0, -3.8).block(4.2, 2.6, 3, 0x5a3cc8).block(4.2, 4, 2, 0x5a3cc8, { y: 2.6, z: -0.5 }).block(0.3, 6.8, 3.2, INK.rani, { x: 2.15, z: -0.05 }).block(0.3, 6.8, 3.2, INK.rani, { x: -2.15, z: -0.05 }).box(4.1, 0.3, 1.3, 0x43336b, { y: 2.72, z: 1.05, rx: 0.2 }).rod(0.07, 0.7, INK.cream, { x: -1, y: 3.1, z: 1.1 }).ball(0.24, INK.red, { x: -1, y: 3.5, z: 1.1, glow: 0.5 });
      for (let i = 0; i < 3; i++) k.rod(0.2, 0.16, [INK.marigold, INK.parrot, INK.peacock][i], { x: 0.3 + i * 0.55, y: 2.92, z: 1.1, glow: 0.8 }, 10);
      k.block(0.8, 0.9, 0.1, 0x43336b, { y: 0.7, z: 1.5 }).block(0.12, 0.3, 0.06, 0xff4a4a, { y: 1, z: 1.58, glow: 1 });
      wall(a, -1, -3.8, 2); wall(a, 1, -3.8, 2);
      label(a, 'RK8', 0, 6, -2.72, 4, 0, '#fff0cf', '#e02a6d');
      this.arcade = board(96, 72, () => undefined);
      hang(picture(3.5, 2.5, this.arcade.map, 1), a, 0, 4.25, -3.28);
    }

    // easel: whatever you draw hangs here
    {
      const e = p.easel;
      put(e, 0, -3.4).box(0.2, 5.4, 0.2, INK.wood, { x: 1.5, y: 2.5, rz: 0.16 }).box(0.2, 5.4, 0.2, INK.wood, { x: -1.5, y: 2.5, rz: -0.16 }).box(0.2, 5.2, 0.2, INK.wood, { y: 2.4, z: -1, rx: 0.3 }).block(4.6, 0.2, 0.5, INK.wood, { y: 1.2, z: 0.15 }).block(4.5, 3.3, 0.12, 0xdcc9a8, { y: 1.4, z: 0.1 });
      wall(e, 0, -3.6, 1.9);
      [INK.rani, INK.marigold, INK.peacock, INK.parrot].forEach((c, i) => put(e, 3.6 + (i % 2) * 0.9, -2.8 + Math.floor(i / 2) * 1).cyl(0.36, 0.34, 0.6, 0xcfc8da, {}, 10).cyl(0.32, 0.32, 0.06, c, { y: 0.58, glow: 0.4 }, 10));
      this.easel = board(256, 184, (c, w, h) => blankCanvas(c, w, h));
      hang(picture(4.2, 3.02, this.easel.map, 0.75), e, 0, 3.05, -3.22);
    }

    // cinema: a drive-in that shows whoever is watching
    {
      const c = p.cinema;
      put(c, 0, -5.4).block(0.4, 3, 0.4, 0x6b5fa8, { x: 4 }).block(0.4, 3, 0.4, 0x6b5fa8, { x: -4 }).block(10.6, 7.2, 0.4, 0x43336b, { y: 1.9 }).block(11, 0.3, 0.7, INK.marigold, { y: 9.1 });
      wall(c, -3.4, -5.4, 1.4); wall(c, 0, -5.4, 1.4); wall(c, 3.4, -5.4, 1.4);
      for (let i = 0; i < 15; i++) k.ball(0.16, i % 2 ? INK.rani : 0xffd873, { x: -5.2 + i * 0.743, y: 9.5, z: 0.1, glow: 1 }, 0);
      this.cinema = board(192, 128, () => undefined);
      this.cinemaMesh = picture(9.9, 6.6, this.cinema.map, 1);
      hang(this.cinemaMesh, c, 0, 5.5, -5.15);
      // popcorn
      put(c, 5.6, -2.4, -0.7).block(1.3, 1.1, 0.9, INK.red).block(1.4, 0.12, 1, INK.white, { y: 1.1 }).block(1.1, 0.8, 0.7, 0xffe9a8, { y: 1.22, glow: 0.6 }).block(1.5, 0.16, 1.1, INK.rani, { y: 2.05 });
      wall(c, 5.6, -2.4, 0.9);
      ([[-4.6, 1.2, INK.peacock], [4.6, 1.5, INK.rani], [-4.9, 4.4, INK.marigold]] as const).forEach(([x, z, color]) => {
        put(c, x, z, Math.PI).block(1.6, 0.6, 3, color, { y: 0.3 }).block(1.35, 0.55, 1.5, 0x43336b, { y: 0.9, z: -0.2 }).box(0.3, 0.2, 0.1, 0xff4a4a, { x: 0.55, y: 0.65, z: -1.5, glow: 1 }).box(0.3, 0.2, 0.1, 0xff4a4a, { x: -0.55, y: 0.65, z: -1.5, glow: 1 });
        for (const [wx, wz] of [[0.75, 0.9], [-0.75, 0.9], [0.75, -0.9], [-0.75, -0.9]]) k.rod(0.32, 0.2, 0x33264f, { x: wx, y: 0.32, z: wz, rz: Math.PI / 2 }, 9);
        wall(c, x, z, 1.5);
      });
    }

    // summary: a tower of pages, and the one page that matters
    {
      const s = p.summary;
      put(s, 0, -3).cyl(3, 3.2, 0.3, 0x8f6aa8, {}, 12);
      wall(s, 0, -3, 1.9);
      const words = board(128, 32, (c, w, h) => { c.fillStyle = '#fff3d9'; c.fillRect(0, 0, w, h); c.fillStyle = '#5a4a70'; for (let i = 0; i < 4; i++) { let x = 5; while (x < w - 10) { const l = 6 + ((x * 7 + i * 13) % 15); c.fillRect(x, 4 + i * 7, Math.min(l, w - 6 - x), 4); x += l + 4; } } });
      const m = paint({ map: words.map, glow: 0.25 });
      for (let i = 0; i < 10; i++) {
        const g = new THREE.Group();
        const geo = new THREE.BoxGeometry(3.1, 0.82, 2.4);
        geo.setAttribute('aCol', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 4).fill(1), 4));
        const box = new THREE.Mesh(geo, m);
        box.position.set(Math.sin(i * 2.4) * 0.18, 0.72 + i * 0.86, Math.cos(i * 1.9) * 0.14);
        box.rotation.y = Math.sin(i * 1.7) * 0.16;
        g.add(box);
        hang(g, s, 0, 0, -3);
        this.pages.push(g);
      }
      const one = board(128, 160, (c, w, h) => { c.fillStyle = '#ffd873'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a1f3d'; c.font = '800 34px "Anek Latin Variable", sans-serif'; c.fillText('In short', 12, 44); for (let i = 0; i < 3; i++) c.fillRect(12, 66 + i * 26, 92 - i * 18, 10); });
      const page = picture(2.4, 3, one.map, 0.9);
      page.position.y = 2.1;
      this.summary.add(page);
      this.summary.visible = false;
      hang(this.summary, s, 0, 0, -3);
    }

    // telescope: an observatory, and an instrument to write in the sky with
    {
      const t = p.telescope, ox = -2.7, oz = -6.3;
      put(t, ox, oz, 0.35).cyl(2.7, 2.9, 0.3, 0x8f8aa6, {}, 16).cyl(2.3, 2.3, 2.3, INK.cream, { y: 0.3 }, 16).cyl(2.42, 2.42, 0.2, INK.marigold, { y: 2.55 }, 16).dome(2.35, INK.teal, { y: 2.7 });
      // the slit in the dome, with a barrel looking out of it
      for (let i = 0; i < 5; i++) { const a = 0.35 + i * 0.24; k.box(0.66, 0.62, 0.12, 0x1a1024, { y: 2.7 + Math.sin(a) * 2.36, z: Math.cos(a) * 2.36, rx: -a }); }
      k.rod(0.3, 1.5, INK.marigold, { y: 4.05, z: 1.85, rx: Math.PI / 2 - 0.75 }, 10).rod(0.38, 0.3, INK.rani, { y: 4.5, z: 2.33, rx: Math.PI / 2 - 0.75 }, 10);
      k.block(0.9, 1.6, 0.2, INK.wood, { y: 0.3, z: 2.25 }).ball(0.09, 0xffd873, { x: 0.28, y: 1.1, z: 2.4, glow: 1 }, 0).block(1.5, 0.15, 0.7, 0x8f8aa6, { z: 3 });
      for (const a of [-1.1, 1.1, 2.4]) k.box(0.5, 0.5, 0.12, 0xffd873, { x: Math.sin(a) * 2.28, y: 1.5, z: Math.cos(a) * 2.28, ry: a, glow: 1 });
      wall(t, ox, oz, 2.75);
      // a star chart laid into the floor
      put(t, 1.6, -1.9).floor(3.1, 0x4a4290, 0.05).floor(2.75, 0x2c2560, 0.08);
      for (let i = 0; i < 12; i++) { const a = i * 0.524; k.ball(i % 3 ? 0.07 : 0.13, i % 3 ? INK.cream : INK.marigold, { x: Math.cos(a) * 2.45, z: Math.sin(a) * 2.45, y: 0.12, glow: 1 }, 0); }
      put(t, 1.6, -2.2);
      for (let i = 0; i < 3; i++) { const a = i * 2.094; k.box(0.14, 2.3, 0.14, INK.wood, { x: Math.cos(a) * 0.45, z: Math.sin(a) * 0.45, y: 1.05, rz: Math.cos(a) * 0.4, rx: -Math.sin(a) * 0.4 }); }
      k.base.multiply(new THREE.Matrix4().makeTranslation(0, 2.5, 0)).multiply(new THREE.Matrix4().makeRotationX(0.45));
      k.rod(0.42, 1.8, INK.marigold, { rx: Math.PI / 2, z: 0.2 }, 10).rod(0.56, 1.5, INK.rani, { rx: Math.PI / 2, z: -1.3 }, 10).rod(0.6, 0.14, INK.marigold, { rx: Math.PI / 2, z: -2 }, 10).rod(0.24, 0.6, INK.dark, { rx: Math.PI / 2, z: 1.3 }, 8).rod(0.5, 0.06, 0x9ff0ff, { rx: Math.PI / 2, z: -2.1, glow: 1 }, 10);
      wall(t, 1.6, -2.2, 0.8);
    }

    // rocket: a landing pad waiting for its booster
    {
      const r = p.rocket;
      put(r, 0, -3).cyl(4.6, 4.9, 0.3, 0x6f6888, {}, 28).cyl(4.2, 4.2, 0.33, 0x4d3f7a, {}, 28).cyl(3.1, 3.1, 0.35, INK.marigold, {}, 28).cyl(2.8, 2.8, 0.37, 0x4d3f7a, {}, 28).block(3.6, 0.4, 0.5, INK.cream, { ry: 0.785 }).block(3.6, 0.4, 0.5, INK.cream, { ry: -0.785 });
      for (let i = 0; i < 10; i++) { const a = i * 0.628; k.ball(0.17, 0xff4a4a, { x: Math.cos(a) * 4.5, z: Math.sin(a) * 4.5, y: 0.42, glow: 1 }, 0); }
      put(r, -7.2, -4.4).block(0.9, 9.5, 0.9, INK.red).block(3, 0.4, 0.6, INK.white, { y: 6.6, x: 1.2 }).block(1.3, 0.5, 1.3, INK.white, { y: 9.5 }).ball(0.24, 0xff4a4a, { y: 10.3, glow: 1 }, 0);
      wall(r, -7.2, -4.4, 1.1);
      put(r, 5.8, 2.4, -0.7).block(1.6, 1.1, 0.8, INK.teal).box(1.5, 0.1, 0.9, INK.cream, { y: 1.2, rx: 0.3 }).box(0.5, 0.3, 0.5, INK.red, { y: 1.4, glow: 0.8 });
      wall(r, 5.8, 2.4, 1);
      hang(this.rocket.root, r, 0, 0.35, -3);
    }

    // board: everything that did not get its own building
    {
      const b = p.board;
      put(b, 0, -3).block(0.3, 4.4, 0.3, INK.wood, { x: 3 }).block(0.3, 4.4, 0.3, INK.wood, { x: -3 }).block(6.6, 3.2, 0.2, 0xb9784a, { y: 1.1 }).block(7, 0.2, 1, INK.rani, { y: 4.4 });
      const r = dice(8);
      for (let i = 0; i < 14; i++) k.box(0.7 + r() * 0.35, 0.55 + r() * 0.3, 0.05, [INK.cream, 0xffd873, 0xff9fc0, 0x9fe8f0, 0xb8f0a0][i % 5], { x: -2.6 + (i % 7) * 0.87, y: 2 + Math.floor(i / 7) * 1.3 + r() * 0.2, z: 0.14, rz: (r() - 0.5) * 0.3, glow: 0.2 });
      wall(b, -1.9, -3, 1.2); wall(b, 0, -3, 1.2); wall(b, 1.9, -3, 1.2);
    }

    // robot: stands on its own little stage
    {
      const r = p.robot;
      put(r, 0, -2.4).cyl(2.2, 2.5, 0.35, INK.violet, {}, 12).cyl(1.9, 1.9, 0.37, INK.marigold, {}, 12);
      hang(this.robot.root, r, 0, 0.36, -2.4);
      wall(r, 0, -2.4, 1.7);
      lampRow(r, [-4.4, 3.6, -4.4], [4.4, 3.6, -4.4], 12, 0.9);
      put(r, -4.4, -4.4).block(0.16, 3.7, 0.16, INK.wood);
      put(r, 4.4, -4.4).block(0.16, 3.7, 0.16, INK.wood);
    }

    // lake: a jetty, a boat, ducks, and lanterns on the water
    {
      const l = p.lake;
      const level = (x: number, z: number, y: number, ry = 0) => { k.base.copy(planet.at(l, x, z, ry, y - planet.height(l.dir(x, z)))); return k; };
      const deck = (far: number, across = 0): [number, number] => [POND.x + JETTY.x * far + JETTY.z * across, POND.z + JETTY.z * far - JETTY.x * across];
      const out = Math.atan2(JETTY.x, JETTY.z);
      for (let d = JETTY.to, i = 0; d >= JETTY.from; d -= 0.42, i++) level(...deck(d), JETTY.top, out).box(JETTY.half * 2, 0.12, 0.36, i % 2 ? 0xb8703f : INK.wood, { y: -0.06 });
      for (const d of [7.4, 5.6, 3.85]) for (const s of [1, -1]) level(...deck(d, s * (JETTY.half + 0.06)), -1.5).block(0.16, 2.5, 0.16, 0x7a4a35).ball(0.13, INK.cream, { y: 2.55 }, 0);
      // a lantern on a bent post lights the end
      level(...deck(3.8, JETTY.half + 0.06), 0.9, out).block(0.1, 1.5, 0.1, 0x7a4a35).box(0.1, 0.1, 0.7, 0x7a4a35, { y: 1.5, z: -0.3 }).box(0.32, 0.42, 0.32, 0xffb84a, { y: 1.16, z: -0.56, glow: 1 }).box(0.42, 0.07, 0.42, INK.rani, { y: 1.4, z: -0.56 });
      level(-11.6, -7.2, WATER, 0.5).box(1.4, 0.4, 3, INK.red, { y: 0.1 }).box(1.1, 0.1, 2.6, INK.cream, { y: 0.32 }).block(0.1, 2.6, 0.1, INK.wood, { y: 0.3 }).block(0.06, 1.7, 1.3, INK.cream, { y: 1, z: 0.7 }).block(0.07, 0.3, 1.3, INK.rani, { y: 1.5, z: 0.7 });
      const r = dice(21);
      for (let i = 0; i < 9; i++) { const a = 1.9 + i * 0.5, d = 5.4 + r() * 1.2, x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d; level(x, z, WATER + 0.03).cyl(0.34 + r() * 0.2, 0.3, 0.05, 0x3fae4a, {}, 8); if (i % 2) k.ball(0.15, 0xff9fc0, { y: 0.14, glow: 0.5 }, 0); }
      // reeds and stones along the bank, blossom behind
      for (let i = 0; i < 16; i++) { const a = 1.7 + i * 0.27, x = POND.x + Math.cos(a) * 7.7, z = POND.z + Math.sin(a) * 7.7; put(l, x, z, a); if (i % 3) for (let j = 0; j < 3; j++) k.box(0.07, 1 + r() * 0.6, 0.07, 0x6fbf5a, { x: j * 0.16 - 0.16, y: 0.4, rz: (j - 1) * 0.12 }).box(0.11, 0.3, 0.11, 0x8a4f2a, { x: j * 0.2 - 0.2, y: 1.1 }); else k.ball(0.38, 0x9a8fb0, { y: 0.12 }, 0); }
      for (const [x, z, size] of [[-7, 5.2, 1.25], [4.9, -4.6, 1.35], [7.2, 4.6, 1.1]] as const) {
        put(l, x, z, x).cyl(0.16 * size, 0.28 * size, 1.7 * size, 0x6e4433, {}, 6).box(0.12, 1.1 * size, 0.12, 0x6e4433, { x: 0.4 * size, y: 1.8 * size, rz: -0.8 });
        k.ball(1.1 * size, 0xff9fc0, { y: 2.5 * size, glow: 0.15 }).ball(0.8 * size, 0xffc4d8, { x: 0.95 * size, y: 2.55 * size, glow: 0.2 }).ball(0.75 * size, 0xff86ae, { x: -0.8 * size, y: 2.3 * size, z: 0.3, glow: 0.15 });
        for (let i = 0; i < 7; i++) k.ball(0.07, 0xffc4d8, { x: Math.cos(i * 2.4) * (0.7 + i * 0.16), z: Math.sin(i * 2.4) * (0.7 + i * 0.16), y: 0.06, glow: 0.5 }, 0);
        wall(l, x, z, 0.5);
      }
      // a bench for looking at it all
      put(l, 2.4, -2.6, -1.1).block(1.9, 0.12, 0.55, INK.wood, { y: 0.5 }).block(1.9, 0.45, 0.1, INK.wood, { y: 0.72, z: -0.28 }).block(0.12, 0.5, 0.5, 0x43336b, { x: 0.75 }).block(0.12, 0.5, 0.5, 0x43336b, { x: -0.75 });
      wall(l, 2.4, -2.6, 0.75);

      const glow = new Kit();
      glow.block(0.42, 0.44, 0.42, 0xffb84a, { glow: 1 }).block(0.6, 0.08, 0.6, INK.rani, { y: -0.04 }).block(0.5, 0.06, 0.5, INK.rani, { y: 0.44 });
      const lantern = glow.geometry();
      const float = (mesh: THREE.Mesh, ring: number, turn: number, speed: number, lift = 0) => { mesh.matrixAutoUpdate = false; this.group.add(mesh); this.floats.push({ mesh, ring, turn, speed, lift }); };
      for (let i = 0; i < 6; i++) float(new THREE.Mesh(lantern, plain()), 4.5 + (i % 3) * 0.55, 2 + i * 0.62, 0);
      float(duck(), 2.1, 0, 0.22, 0.05);
      float(duck(), 2.1, -0.5, 0.22, 0.05);
      this.drift(0, 0);
    }

    const still = k.mesh(plain());
    still.frustumCulled = false;
    this.group.add(still);

    const puff = new Kit();
    puff.box(1, 1, 1, INK.white, { glow: 1 });
    this.smoke = new THREE.InstancedMesh(puff.geometry(), paint(), 160);
    this.smoke.frustumCulled = false;
    this.group.add(this.smoke);
  }

  /** Puts every car where its driver has got to, and keeps the timing screen up to date. */
  race(school: School, dt: number) {
    const { at, length } = school.road;
    school.cars.forEach((car, i) => {
      // before the off they roll up to the line in a queue
      const queue = car.distance === 0 && car.time === 0 ? Math.max(0, car.wait) * 3.2 : 0;
      const spot = (((car.distance - queue) / length) * NODES + NODES) % NODES, n = Math.floor(spot), f = spot - n;
      const p = at[n % NODES], q = at[(n + 1) % NODES];
      const hx = p.hx + (q.hx - p.hx) * f, hz = p.hz + (q.hz - p.hz) * f, lane = ((i % 3) - 1) * 0.5;
      this.slid[i] = car.slide >= 0 ? this.slid[i] + car.speed * dt : 0;
      const x = p.x + (q.x - p.x) * f - hz * lane + hx * this.slid[i], z = p.z + (q.z - p.z) * f + hx * lane + hz * this.slid[i];
      const place = this.planet.places.track, d = place.dir(x, z), spin = car.slide >= 0 ? car.slide * (i % 2 ? 8 : -8) : 0;
      stand(d, place.front.clone().applyAxisAngle(d, Math.atan2(hx, hz) + spin), R + 0.09, this.cars[i].matrix);
      this.cars[i].matrixWorldNeedsUpdate = true;
    });
    const key = `${school.crashes} ${Math.round(school.furthest * 100)} ${school.laps} ${school.best}`;
    if (key === this.shown) return;
    this.shown = key;
    this.timing.redraw((c, w, h) => {
      c.fillStyle = '#14122b';
      c.fillRect(0, 0, w, h);
      c.textBaseline = 'middle';
      c.font = '800 38px "Anek Latin Variable", sans-serif';
      const say = (text: string, y: number, ink: string) => { c.fillStyle = ink; c.fillText(text, 10, y, w - 20); };
      if (!school.furthest) { say('Press the button', 26, '#ffd873'); say('They know nothing', 64, '#ff7fa8'); } else {
        say(`${school.crashes} crash${school.crashes === 1 ? '' : 'es'}`, 26, '#ff7fa8');
        say(school.best === null ? `${Math.round(school.furthest * 100)}% of a lap` : `Best lap ${school.best.toFixed(2)}`, 64, '#ffd873');
      }
      // one bar for each stretch of road: how fast they dare to take it
      const n = school.memory.length, wide = (w - 20) / n;
      school.memory.forEach((v, i) => { const tall = 6 + Math.max(0, (v - 3) / 15) * 46; c.fillStyle = v < 7 ? '#ff3d7f' : v < 11 ? '#ffb000' : '#3fbf5f'; c.fillRect(10 + i * wide, h - 5 - tall, wide - 3, tall); });
    });
  }
  /** Where a car is right now, for smoke. */
  carSpot(i: number) { return new THREE.Vector3().setFromMatrixPosition(this.cars[i].matrix); }

  /** Writes a name in the sky behind the telescope. An empty one clears it. */
  stars(name: string) {
    if (this.sky) { this.sky.removeFromParent(); this.sky.geometry.dispose(); this.sky.dispose(); this.sky = null; }
    const text = [...name.trim()].slice(0, 14).join('');
    if (!text) return;
    const canvas = document.createElement('canvas'), h = 18;
    canvas.width = 190;
    canvas.height = h;
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    c.font = '700 14px "JetBrains Mono Variable", ui-monospace, monospace';
    c.textBaseline = 'middle';
    c.fillStyle = '#fff';
    c.fillText(text, 2, h / 2);
    const w = Math.min(canvas.width, Math.ceil(c.measureText(text).width) + 4), ink = c.getImageData(0, 0, w, h).data, on: [number, number][] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ink[(y * w + x) * 4 + 3] > 120) on.push([x - w / 2, h / 2 - y]);
    if (!on.length) return;
    const p = this.planet.places.telescope, step = Math.min(0.42, 32 / w), r = dice(4);
    const star = new Kit();
    star.ball(0.5, INK.white, { glow: 1 }, 0);
    const m = new THREE.InstancedMesh(star.geometry(), paint(), on.length);
    const at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), one = new THREE.Matrix4(), ink2 = new THREE.Color();
    const middle = p.up.clone().multiplyScalar(R + 12.8).addScaledVector(p.front, -30).addScaledVector(p.side, 1.6);
    on.forEach(([x, y], i) => {
      at.copy(middle).addScaledVector(p.side, x * step).addScaledVector(p.up, y * step).addScaledVector(p.front, (r() - 0.5) * 0.4);
      m.setMatrixAt(i, one.compose(at, turn, size.setScalar(step * (1.02 + r() * 0.22))));
      m.setColorAt(i, ink2.setHex([0xfff6d8, 0xfff6d8, 0xffd873, 0xbfeaff][Math.floor(r() * 4)]));
    });
    m.frustumCulled = false;
    this.group.add(m);
    this.sky = m;
  }

  /** How high the jetty is above the planet's radius, or null anywhere else. Whoever walks there should stand on it. */
  deck(d: THREE.Vector3) {
    const l = this.planet.places.lake, up = d.dot(l.up);
    if (up < 0.9) return null;
    const x = (d.dot(l.side) / up) * R - POND.x, z = (d.dot(l.front) / up) * R - POND.z;
    const far = x * JETTY.x + z * JETTY.z, across = x * JETTY.z - z * JETTY.x;
    return far > JETTY.from - 0.2 && far < JETTY.to + 0.2 && Math.abs(across) < JETTY.half ? JETTY.top : null;
  }

  /** Sends a paper boat off from the end of the jetty. */
  launch() {
    const mesh = paperBoat();
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    this.boats.push({ mesh, age: 0, ring: 1 + ((this.sailed++ * 0.62) % 2.1) });
    if (this.boats.length > 5) { const old = this.boats.shift()!; old.mesh.removeFromParent(); old.mesh.geometry.dispose(); }
  }

  /** Everything afloat bobs and wanders. */
  drift(t: number, dt: number) {
    const l = this.planet.places.lake, start = Math.atan2(JETTY.z, JETTY.x);
    const set = (m: THREE.Mesh, ring: number, a: number, lift: number, way: number, seed: number) => {
      const d = l.dir(POND.x + Math.cos(a) * ring, POND.z + Math.sin(a) * ring);
      stand(d, l.front.clone().applyAxisAngle(d, way + Math.sin(t * 0.9 + seed) * 0.12), R + WATER + lift + Math.sin(t * 1.6 + seed * 2) * 0.05, m.matrix);
      m.matrixWorldNeedsUpdate = true;
    };
    // a heading of 0 looks along the front, so going round clockwise is this much of a turn
    this.floats.forEach((f, i) => { const a = f.turn + t * f.speed; set(f.mesh, f.ring, a, f.lift, f.speed ? -a : i, i); });
    this.boats.forEach((b, i) => {
      b.age += dt;
      const e = 1 - Math.exp(-b.age * 0.35), a = start - b.age * 0.13 * e;
      set(b.mesh, 3.3 + (b.ring - 3.3) * e, a, 0.02, Math.PI - a + (1 - e) * 1.2, i * 1.7);
    });
  }
}

export function idleCover(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#2a1f3d';
  c.fillRect(0, 0, w, h);
  ([['#ff3d7f', 0.42], ['#ffb000', 0.33], ['#2a1f3d', 0.24], ['#39c7d9', 0.15], ['#2a1f3d', 0.05]] as const).forEach(([f, r]) => { c.fillStyle = f; c.beginPath(); c.arc(w / 2, h / 2, w * r, 0, 7); c.fill(); });
}

export function blankCanvas(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#fff3d9';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#ff3d7f';
  c.lineWidth = 9;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(w * 0.22, h * 0.62);
  c.bezierCurveTo(w * 0.35, h * 0.1, w * 0.45, h * 1.05, w * 0.58, h * 0.45);
  c.bezierCurveTo(w * 0.64, h * 0.2, w * 0.74, h * 0.4, w * 0.8, h * 0.55);
  c.stroke();
}

export type { PlaceId };
