import * as THREE from 'three';
import { caster, CASTS, INK, Kit, light, paint, shade, type Spot } from './kit';

export const R = 36;
const WATER = -0.5;

const V = () => new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Sixteen spots spread evenly over the planet, each named for what stands there. */
const NAMES = ['home', 'radio', 'helmet', 'dog', 'market', 'track', 'pill', 'arcade', 'easel', 'cinema', 'summary', 'telescope', 'rocket', 'board', 'robot', 'lake'] as const;
export type PlaceId = (typeof NAMES)[number];

/** Repeatable random numbers, so everyone visits the same planet. */
export function dice(seed: number) {
  let s = seed;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function lattice(x: number, y: number, z: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function noise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const u = smooth(0, 1, x - ix), v = smooth(0, 1, y - iy), w = smooth(0, 1, z - iz);
  const l = THREE.MathUtils.lerp;
  return l(
    l(l(lattice(ix, iy, iz), lattice(ix + 1, iy, iz), u), l(lattice(ix, iy + 1, iz), lattice(ix + 1, iy + 1, iz), u), v),
    l(l(lattice(ix, iy, iz + 1), lattice(ix + 1, iy, iz + 1), u), l(lattice(ix, iy + 1, iz + 1), lattice(ix + 1, iy + 1, iz + 1), u), v), w);
}

export class Place {
  readonly up: THREE.Vector3;
  /** The way it faces: toward the road that leads home. */
  front = V();
  side = V();
  constructor(readonly id: PlaceId, up: THREE.Vector3) { this.up = up; }
  face(toward: THREE.Vector3) {
    this.front.copy(toward).addScaledVector(this.up, -toward.dot(this.up)).normalize();
    this.side.crossVectors(this.up, this.front);
  }
  /** The direction from the planet's centre to a spot x to the side and z to the front. */
  dir(x: number, z: number) { return V().copy(this.up).multiplyScalar(R).addScaledVector(this.side, x).addScaledVector(this.front, z).normalize(); }
}

/** Upright at `up`, with +z pointing along `front`. */
export function stand(up: THREE.Vector3, front: THREE.Vector3, height: number, out = new THREE.Matrix4()) {
  const f = V().copy(front).addScaledVector(up, -front.dot(up)).normalize();
  const s = V().crossVectors(up, f);
  return out.makeBasis(s, up, f).setPosition(up.x * height, up.y * height, up.z * height);
}

export type Collider = { dir: THREE.Vector3; r: number };

/** Noise for shaders, matching nothing else: it only paints. */
const grainy = /* glsl */ `
float h31(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/** A rough clump of leaves: a ball with its corners pushed about. */
function clump(kit: Kit, r: number, color: number, o: Spot = {}, squash = 1, rough = 0.34) {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (lattice(Math.round(x * 50) + r * 7, Math.round(y * 50), Math.round(z * 50)) - 0.5) * rough;
    p.setXYZ(i, x * k, y * k * squash, z * k);
  }
  return kit.add(g, color, o);
}

/** Darker near the bottom, lighter on top, and every face a little different, so a shape still reads when it is made of letters. */
function tone(g: THREE.BufferGeometry, low = 0.64, high = 1.16, mix = 0.26) {
  const p = g.attributes.position as THREE.BufferAttribute, c = g.attributes.aCol as THREE.BufferAttribute;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const k = THREE.MathUtils.lerp(low, high, smooth(min.y, max.y, y)) * (1 + (lattice(p.getX(i) * 3, y * 5, p.getZ(i) * 3) - 0.5) * mix);
    for (let j = i; j < i + 3; j++) if (c.getW(j) <= 0) c.setXYZ(j, c.getX(j) * k, c.getY(j) * k, c.getZ(j) * k);
  }
  return g;
}

export class Planet {
  readonly places = {} as Record<PlaceId, Place>;
  readonly roads: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [];
  readonly colliders: Collider[] = [];
  readonly group = new THREE.Group();
  readonly sun = new THREE.Vector3(0.831, 0.504, -0.234).normalize();
  readonly clouds = new THREE.Group();
  readonly moon: THREE.Mesh;
  private list: Place[] = [];
  private hills: { dir: THREE.Vector3; r: number; h: number }[] = [];
  private ponds: { dir: THREE.Vector3; r: number }[] = [];
  private lamps: { dir: THREE.Vector3; r: number; power: number }[] = [];
  private grain = { value: null as THREE.Texture | null };
  private painted = false;
  private view = new THREE.OrthographicCamera(-1, 1, 1, -1, 4, 112);
  private caster = caster();
  private shadow: THREE.WebGLRenderTarget | null = null;
  private kept: { dispose(): void }[] = [];
  private seen = { key: -1, at: V(), wide: 0, age: 0 };
  private plants: { mesh: THREE.InstancedMesh; where: Float32Array; tint: Float32Array | null; n: number }[] = [];
  private eye = V();
  private from = new THREE.Vector4(0, 0, 0, 2);

  constructor() {
    const turn = Math.PI * (3 - Math.sqrt(5));
    NAMES.forEach((id, i) => {
      const y = 1 - (2 * (i + 0.5)) / NAMES.length, r = Math.sqrt(1 - y * y);
      const p = new Place(id, new THREE.Vector3(Math.cos(turn * i) * r, y, Math.sin(turn * i) * r));
      this.places[id] = p;
      this.list.push(p);
    });
    light.uSun.value.copy(this.sun);
    light.uMoon.value.copy(this.sun).negate().add(new THREE.Vector3(0.28, 0.34, 0.5)).normalize();

    const links = [[0, 3], [0, 2], [0, 1], [0, 5], [3, 8], [2, 7], [7, 12], [12, 15], [15, 13], [13, 10], [10, 5], [15, 14], [14, 11], [11, 6], [14, 9], [9, 4], [4, 1], [6, 1], [8, 13], [8, 11], [7, 4]];
    links.forEach(([a, b]) => {
      const p = this.list[a].up, q = this.list[b].up;
      this.roads.push([p, q, V().crossVectors(p, q).normalize()]);
    });
    // each place faces the neighbour you are most likely to arrive from
    const from = [3, 0, 0, 0, 1, 0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 13];
    this.list.forEach((p, i) => p.face(this.list[from[i]].up));

    const mid = (...i: number[]) => i.reduce((v, k) => v.add(this.list[k].up), V()).normalize();
    this.hills = [
      { dir: mid(1, 2, 4), r: 11, h: 6.4 }, { dir: mid(3, 6, 11), r: 10, h: 5.2 }, { dir: mid(2, 5, 10, 7), r: 12, h: 7.4 },
      { dir: mid(9, 12, 14), r: 10, h: 5.6 }, { dir: mid(6, 9, 11), r: 8, h: 4 }, { dir: mid(10, 13, 15), r: 8, h: 3.6 },
    ];
    this.ponds = [{ dir: this.places.lake.dir(-7, -6), r: 8.5 }, { dir: mid(5, 8, 13), r: 8 }, { dir: mid(0, 1, 3), r: 6 }];

    this.group.add(this.before(), this.ground(), this.sky(), this.clouds);
    const move = this.group.updateMatrixWorld;
    this.group.updateMatrixWorld = (force) => { this.trim(); move.call(this.group, force); };
    this.plant();
    this.cloud();
    const m = new Kit();
    m.ball(5, 0xe6def4, { glow: 0.6 }, 2);
    const holes: [number, number, number, number][] = [[3, 2, 3.4, 1.5], [0.6, -2.4, 4.3, 1.2], [-3, 1, 3.8, 1], [-1.4, 3.6, 3.1, 0.8], [-4.4, -1.6, 1.4, 1.3], [4.2, -1.8, -1.7, 1.6], [0.5, 2, -4.4, 1.7], [-2.6, -2.2, -3.6, 1.3]];
    holes.forEach(([x, y, z, r]) => m.ball(r, 0x9288b4, { x: x * 0.86, y: y * 0.86, z: z * 0.86, glow: 0.45 }));
    this.moon = m.mesh();
    this.group.add(this.moon);
  }

  roadAt(d: THREE.Vector3) {
    let least = 99;
    const c = Planet.c;
    for (const [a, b, n] of this.roads) {
      const inside = c.crossVectors(a, d).dot(n) > 0 && c.crossVectors(d, b).dot(n) > 0;
      const far = inside ? Math.abs(Math.asin(clamp(d.dot(n), -1, 1))) : Math.min(d.angleTo(a), d.angleTo(b));
      least = Math.min(least, far * R);
    }
    return least;
  }
  private static c = V();

  /** Height of the ground above the planet's radius. The walking and the picture share this. */
  height(d: THREE.Vector3) {
    let h = (noise(d.x * 3 + 9, d.y * 3 + 4, d.z * 3 + 7) - 0.45) * 2 + (noise(d.x * 7, d.y * 7 + 3, d.z * 7) - 0.5) * 0.7;
    for (const b of this.hills) {
      const a = d.angleTo(b.dir) * R;
      if (a < b.r) h += b.h * Math.pow(smooth(b.r, 0, a), 1.35);
    }
    let flat = smooth(1.6, 5.5, this.roadAt(d));
    for (const p of this.list) flat = Math.min(flat, smooth(8.5, 13, d.angleTo(p.up) * R));
    h *= flat;
    for (const p of this.ponds) {
      const a = d.angleTo(p.dir) * R;
      if (a < p.r) h = THREE.MathUtils.lerp(h, -1.6, smooth(p.r, p.r - 3, a) * smooth(1.4, 3, this.roadAt(d)));
    }
    return h;
  }
  wet(d: THREE.Vector3) { return this.height(d) < WATER - 0.05; }
  floor(d: THREE.Vector3) { return R + Math.max(this.height(d), WATER - 0.35); }

  /** Where something stands: x to the side, z to the front of a place, turned by ry. */
  at(place: Place, x: number, z: number, ry = 0, y = 0) {
    const d = place.dir(x, z);
    return stand(d, V().copy(place.front).applyAxisAngle(d, ry), R + this.height(d) + y);
  }
  block(place: Place, x: number, z: number, r: number) { this.colliders.push({ dir: place.dir(x, z), r }); }

  /** An empty mesh drawn first each frame, which is the moment to look at the world from the sun. */
  private before() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    m.frustumCulled = false;
    m.renderOrder = -20;
    m.onBeforeRender = (r, scene, camera) => {
      if (!this.painted) {
        this.painted = true;
        this.colour(r);
        r.domElement.addEventListener('webglcontextrestored', () => { this.painted = false; this.seen.key = -1; }, { once: true });
      }
      this.cast(r, scene, camera);
    };
    return m;
  }

  /** Keeps a list of plants that can be thinned out to those on this side of the planet. */
  private grows(mesh: THREE.InstancedMesh) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.plants.push({ mesh, n: mesh.count, where: (mesh.instanceMatrix.array as Float32Array).slice(), tint: mesh.instanceColor ? (mesh.instanceColor.array as Float32Array).slice() : null });
  }
  private trim() {
    const high = this.eye.length();
    if (high < R) return;
    // how far round the planet something seven metres tall can still show above the horizon
    const cut = high > R + 30 ? -2 : Math.cos(Math.min(3.1, Math.acos(R / high) + 0.72));
    const x = this.eye.x / high, y = this.eye.y / high, z = this.eye.z / high, was = this.from;
    if (cut === was.w ? cut === -2 : Math.abs(cut - was.w) < 0.03 && x * was.x + y * was.y + z * was.z > 0.998) return;
    was.set(x, y, z, cut);
    for (const { mesh, where, tint, n } of this.plants) {
      const m = mesh.instanceMatrix.array as Float32Array, c = mesh.instanceColor?.array as Float32Array | undefined;
      let k = 0;
      for (let i = 0; i < n; i++) {
        const a = i * 16, px = where[a + 12], py = where[a + 13], pz = where[a + 14];
        if (px * x + py * y + pz * z < cut * Math.hypot(px, py, pz)) continue;
        for (let j = 0; j < 16; j++) m[k * 16 + j] = where[a + j];
        if (c && tint) for (let j = 0; j < 3; j++) c[k * 3 + j] = tint[i * 3 + j];
        k++;
      }
      mesh.count = k;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** The sun never moves, so one flat picture of what it sees gives everything near the camera a real shadow. */
  private cast(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    if (!this.shadow) {
      const depth = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType);
      depth.compareFunction = THREE.LessEqualCompare;
      depth.minFilter = depth.magFilter = THREE.LinearFilter;
      this.shadow = new THREE.WebGLRenderTarget(1024, 1024, { depthTexture: depth, generateMipmaps: false });
      this.kept.push(this.shadow, this.caster);
      this.view.layers.set(CASTS);
    }
    const eye = this.eye.setFromMatrixPosition(camera.matrixWorld), out = eye.length() - R > 14;
    const key = eye.dot(this.sun) / eye.length() > -0.07 || out ? 1 : 0;
    const at = V();
    if (!out) at.set(0, 0, -11).applyMatrix4(camera.matrixWorld).setLength(R);
    const wide = out ? 50 : 27, seen = this.seen;
    // every other frame is enough, unless the view has jumped
    if (key === seen.key && wide === seen.wide && at.distanceTo(seen.at) < 4 && ++seen.age < 2) return;
    Object.assign(seen, { key, wide, age: 0 });
    seen.at.copy(at);

    const v = this.view, from = key ? this.sun : light.uMoon.value;
    v.up.set(Math.abs(from.y) > 0.9 ? 1 : 0, Math.abs(from.y) > 0.9 ? 0 : 1, 0);
    v.position.copy(from);
    v.lookAt(0, 0, 0);
    // move in whole steps, so edges don't crawl as you walk
    const x = V().setFromMatrixColumn(v.matrix.compose(v.position, v.quaternion, v.scale), 0), y = V().setFromMatrixColumn(v.matrix, 1);
    const step = (wide * 2) / 1024;
    at.addScaledVector(x, Math.round(at.dot(x) / step) * step - at.dot(x)).addScaledVector(y, Math.round(at.dot(y) / step) * step - at.dot(y));
    v.position.copy(at).addScaledVector(from, 58);
    v.left = v.bottom = -wide;
    v.right = v.top = wide;
    v.updateProjectionMatrix();
    v.updateMatrixWorld(true);
    light.uKey.value = key;
    light.uShadowAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);

    const into = r.getRenderTarget(), face = r.getActiveCubeFace(), level = r.getActiveMipmapLevel();
    const { overrideMaterial, matrixWorldAutoUpdate } = scene;
    light.uShadow.value = null;
    scene.overrideMaterial = this.caster;
    scene.matrixWorldAutoUpdate = false;
    r.setRenderTarget(this.shadow);
    r.render(scene, v);
    r.setRenderTarget(into, face, level);
    scene.overrideMaterial = overrideMaterial;
    scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
    light.uShadow.value = this.shadow.depthTexture;
  }

  /** Paints what never changes onto two cubes round the planet, once: roads and lamplight, and noise. */
  private colour(r: THREE.WebGLRenderer) {
    const small = Math.min(r.domElement.width, r.domElement.height) < 1000;
    const n = this.roads.length;
    const box = new THREE.BoxGeometry(10, 10, 10);
    const all = { side: THREE.BackSide, depthTest: false, depthWrite: false, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }' };
    const map = new THREE.ShaderMaterial({
      ...all, uniforms: { uA: { value: this.roads.map((q) => q[0]) }, uB: { value: this.roads.map((q) => q[1]) } },
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform vec3 uA[${n}]; uniform vec3 uB[${n}];
        void main() {
          vec3 d = normalize(vD);
          float road = 99.0, along = 0.0;
          for (int i = 0; i < ${n}; i++) {
            vec3 n = normalize(cross(uA[i], uB[i]));
            if (dot(cross(uA[i], d), n) > 0.0 && dot(cross(d, uB[i]), n) > 0.0) {
              float r = abs(asin(clamp(dot(d, n), -1.0, 1.0))) * ${R.toFixed(1)};
              if (r < road) { road = r; along = acos(clamp(dot(uA[i], d), -1.0, 1.0)) * ${R.toFixed(1)}; }
            } else road = min(road, min(acos(clamp(dot(d, uA[i]), -1.0, 1.0)), acos(clamp(dot(d, uB[i]), -1.0, 1.0))) * ${R.toFixed(1)});
          }
          float dash = max(road - 0.17, abs(fract(along / 2.4) - 0.5) * 2.4 - 0.62);
          gl_FragColor = vec4(min(road / 6.0, 1.0), clamp(0.5 - dash * 1.4, 0.0, 1.0), 1.0, 0.0);
        }`,
    });
    const noise = new THREE.ShaderMaterial({
      ...all, fragmentShader: /* glsl */ `
        varying vec3 vD; ${grainy}
        void main() {
          vec3 d = normalize(vD);
          float region = n3(d * 2.6 + 4.0) * 0.65 + n3(d * 6.0) * 0.35;
          float meadow = n3(d * 4.4 + 21.0) * 0.7 + n3(d * 11.0) * 0.3;
          gl_FragColor = vec4(region, meadow, n3(d * 9.0) * 0.45 + n3(d * 26.0) * 0.55, n3(d * 62.0) * 0.6 + n3(d * 118.0) * 0.4);
        }`,
    });
    const quad = new THREE.PlaneGeometry(2, 2);
    const spots = (list: { dir: THREE.Vector3; r: number; power: number }[], lamp: boolean) => {
      const m = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
        side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
        // lamplight adds to one channel, dirt multiplies into another
        blendSrc: lamp ? THREE.OneFactor : THREE.ZeroFactor, blendDst: lamp ? THREE.OneFactor : THREE.SrcColorFactor,
        blendSrcAlpha: lamp ? THREE.OneFactor : THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        vertexShader: 'varying vec3 vP; void main() { vP = vec3(position.xy, instanceMatrix[3][3]); vP.z = length(instanceMatrix[2].xyz); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vP; void main() { float k = smoothstep(1.0, ${lamp ? '0.0' : '0.35'}, length(vP.xy)) * vP.z; gl_FragColor = ${lamp ? 'vec4(0.0, 0.0, 0.0, k)' : 'vec4(1.0, 1.0, 1.0 - k, 1.0)'}; }`,
      }), list.length);
      const t = new THREE.Matrix4(), z = V(), x = V(), y = V();
      list.forEach((o, i) => {
        z.copy(o.dir); x.set(Math.abs(z.y) > 0.9 ? 1 : 0, Math.abs(z.y) > 0.9 ? 0 : 1, 0).cross(z).normalize(); y.crossVectors(z, x);
        const k = (o.r / R) * 4;
        m.setMatrixAt(i, t.makeBasis(x.multiplyScalar(k), y.multiplyScalar(k), z.clone().multiplyScalar(o.power)).setPosition(o.dir.x * 4, o.dir.y * 4, o.dir.z * 4));
      });
      m.frustumCulled = false;
      m.renderOrder = 1;
      return m;
    };
    const make = (size: number, ...what: THREE.Object3D[]) => {
      const t = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
      const s = new THREE.Scene();
      s.add(...what);
      new THREE.CubeCamera(0.1, 50, t).update(r, s);
      what.forEach((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); ((o as THREE.Mesh).material as THREE.Material).dispose(); });
      this.kept.push(t);
      return t.texture;
    };
    const dirt = spots(this.colliders.map((c) => ({ dir: c.dir, r: c.r * 1.5 + 0.55, power: 0.62 })), false);
    light.uMap.value = make(small ? 512 : 768, new THREE.Mesh(box, map), dirt, spots(this.lamps, true));
    this.grain.value = make(small ? 256 : 384, new THREE.Mesh(box, noise));
    box.dispose();
    quad.dispose();
  }

  private ground() {
    const from = new THREE.IcosahedronGeometry(1, 52).attributes.position as THREE.BufferAttribute;
    const seen = new Map<number, number>();
    const pos: number[] = [], raw: number[] = [], index: number[] = [];
    const d = V();
    for (let i = 0; i < from.count; i++) {
      d.fromBufferAttribute(from, i).normalize();
      const key = (Math.round(d.x * 4e3) + 5e3) * 1e8 + (Math.round(d.y * 4e3) + 5e3) * 1e4 + Math.round(d.z * 4e3) + 5e3;
      let at = seen.get(key);
      if (at === undefined) {
        const h = this.height(d), r = R + Math.max(h, WATER);
        at = raw.length;
        seen.set(key, at);
        raw.push(h);
        pos.push(d.x * r, d.y * r, d.z * r);
      }
      index.push(at);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aRaw', new THREE.Float32BufferAttribute(raw, 1));
    g.setIndex(index);
    g.computeVertexNormals();
    const m = new THREE.ShaderMaterial({
      uniforms: { ...light, uGrain: this.grain },
      vertexShader: /* glsl */ `attribute float aRaw; varying vec3 vW; varying vec3 vN; varying float vRaw; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; vRaw = aRaw; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW; varying vec3 vN; varying float vRaw;
        uniform samplerCube uGrain;
        ${shade}
        float h31(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
        void main() {
          vec3 d = normalize(vW);
          vec3 n = normalize(vN);
          vec4 map = textureCube(uMap, d), grain = textureCube(uGrain, d);
          float h = length(vW) - ${R.toFixed(1)}, road = map.r * 6.0;
          float near = smoothstep(30.0, 12.0, length(cameraPosition - vW)) * uFog;
          float glow = 0.0, loud = 0.62;
          vec3 c;
          if (vRaw < ${WATER.toFixed(2)}) {
            // water: shallow to deep, foam where it meets the sand, and a path of light under the sun
            vec3 drift = vec3(sin(uTime * 0.31 + d.y * 23.0), sin(uTime * 0.27 + d.z * 21.0), sin(uTime * 0.23 + d.x * 25.0)) * 0.008;
            vec4 w = textureCube(uGrain, d + drift), v = textureCube(uGrain, d.yzx - drift * 1.7);
            float wave = w.a * 0.6 + v.b * 0.4, deep = smoothstep(-0.55, -1.5, vRaw);
            c = mix(vec3(0.16, 0.74, 0.76), vec3(0.03, 0.26, 0.54), deep);
            c = mix(c, vec3(0.3, 0.86, 0.94), smoothstep(0.52, 0.62, wave) * (1.0 - deep * 0.45));
            float foam = smoothstep(0.46, 0.16, ${(-WATER).toFixed(2)} * -1.0 - vRaw + (wave - 0.5) * 0.7 + sin(uTime * 0.9 + grain.g * 20.0) * 0.05);
            vec3 view = normalize(cameraPosition - vW);
            vec3 ripple = normalize(d + (vec3(w.a, v.a, w.b) - 0.5) * 0.36);
            float glint = pow(max(dot(reflect(-view, ripple), dot(d, uSun) > -0.1 ? uSun : uMoon), 0.0), 26.0);
            c = mix(c, vec3(0.94, 1.0, 1.0), foam);
            c = mix(c, airAt(reflect(-view, d), dot(d, uSun)) * 1.5, pow(1.0 - max(dot(view, d), 0.0), 2.5) * 0.55);
            c += mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.86, 0.5), uKey) * glint * 1.3;
            glow = clamp(glint * 1.6 + foam * 0.3, 0.0, 1.0);
            n = d;
            loud = 0.6 + max(glow, foam * 0.6) * 0.4;
          } else {
            // three kinds of grass, meadows of flowers, then sand, rock and snow
            float blade = smoothstep(0.24, 0.76, grain.b * 0.5 + grain.a * 0.5);
            vec3 lush = mix(vec3(0.05, 0.31, 0.17), vec3(0.34, 0.74, 0.25), blade);
            vec3 gold = mix(vec3(0.3, 0.36, 0.08), vec3(0.86, 0.8, 0.26), blade);
            vec3 cool = mix(vec3(0.03, 0.28, 0.3), vec3(0.16, 0.66, 0.5), blade);
            c = mix(mix(cool, lush, smoothstep(0.32, 0.46, grain.r)), gold, smoothstep(0.56, 0.68, grain.r));
            float bloom = smoothstep(0.55, 0.64, grain.g);
            float speck = h31(floor(d * 300.0));
            if (speck > 1.0 - 0.075 * bloom * near && h < 1.6) {
              float kind = h31(floor(d * 9.0) + 3.0);
              c = kind < 0.35 ? vec3(1.0, 0.36, 0.6) : kind < 0.7 ? vec3(1.0, 0.82, 0.25) : vec3(0.78, 0.6, 1.0);
              loud = 0.95;
            }
            float steep = 1.0 - dot(n, d);
            float high = h + (grain.b - 0.5) * 1.5;
            vec3 stone = mix(vec3(0.3, 0.22, 0.36), vec3(0.72, 0.55, 0.54), blade);
            stone *= 0.78 + 0.34 * step(0.5, fract(h * 1.1 + grain.b * 0.6));
            c = mix(c, stone, smoothstep(1.9, 2.6, high + steep * 5.0) * step(0.9, h));
            c = mix(c, mix(vec3(0.6, 0.68, 0.94), vec3(0.98, 0.96, 0.97), blade), smoothstep(3.7, 4.2, high));
            vec3 sand = mix(vec3(0.84, 0.6, 0.32), vec3(1.0, 0.86, 0.54), blade);
            sand *= mix(0.66, 1.0, smoothstep(-0.46, -0.36, vRaw + (grain.a - 0.5) * 0.1));
            c = mix(sand, c, smoothstep(-0.22, -0.06, vRaw + (grain.b - 0.5) * 0.24));
            // worn earth beside the road, then the road
            c = mix(c, mix(vec3(0.42, 0.29, 0.2), vec3(0.62, 0.45, 0.28), blade), smoothstep(2.3, 1.55, road + (grain.a - 0.5) * 0.9) * 0.75);
            if (road < 1.5) {
              c = mix(vec3(0.4, 0.24, 0.32), vec3(0.62, 0.4, 0.42), grain.a * 0.7 + grain.b * 0.3) * (0.86 + 0.2 * smoothstep(0.2, 0.8, abs(road - 0.62)));
              if (road > 1.22) { c = vec3(1.0, 0.89, 0.66); loud = 0.72; }
              if (map.g > 0.5) { c = vec3(1.0, 0.76, 0.14); glow = 0.35; loud = 0.8; }
            }
            c *= map.b * 0.55 + 0.45;
            if (uFeet.w > 0.0) c *= 1.0 - 0.6 * smoothstep(uFeet.w, uFeet.w * 0.25, length(vW - uFeet.xyz));
          }
          gl_FragColor = vec4(lightUp(c, n, vW, glow), loud);
        }`,
    });
    return new THREE.Mesh(g, m);
  }

  private sky() {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { ...light, uGrain: this.grain },
      vertexShader: /* glsl */ `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform samplerCube uGrain;
        ${shade}
        float h31(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
        void main() {
          vec3 d = normalize(vD);
          float high = length(cameraPosition);
          vec3 up = cameraPosition / high;
          float air = exp(-max(high - ${(R + 12).toFixed(1)}, 0.0) / 14.0);
          float here = dot(up, uSun), day = smoothstep(-0.28, 0.34, here) * air;
          float e = dot(d, up), s = dot(d, uSun);
          vec4 grain = textureCube(uGrain, d);

          // overhead, then down to the colour far hills fade into; the change comes in wide steps, like a painted board
          vec3 top = mix(vec3(0.03, 0.022, 0.1) * mix(0.55, 1.0, air), vec3(0.07, 0.34, 0.74), day);
          float low = smoothstep(0.5, -0.12, e + (grain.b - 0.5) * 0.05);
          low = mix(low, floor(low * 7.0 + 0.5) / 7.0, 0.55);
          vec3 c = mix(top, airAt(d, here), low * air);

          // high thin cloud by day
          vec4 wisp = textureCube(uGrain, normalize(d * vec3(1.0, 2.2, 1.0) + uTime * 0.0006));
          c = mix(c, c + vec3(0.2, 0.24, 0.24), smoothstep(0.54, 0.74, wisp.r) * day * smoothstep(-0.1, 0.35, e));

          // stars, thickest along the milky way
          float dark = (1.0 - day) * (1.0 - day);
          float band = dot(d, normalize(vec3(0.42, 0.5, 0.76)));
          float way = exp(-band * band * 16.0) * smoothstep(0.3, 0.66, grain.r * 0.55 + grain.b * 0.45);
          c += (mix(vec3(0.17, 0.09, 0.32), vec3(0.1, 0.24, 0.42), grain.g) * way * 1.25 + vec3(0.2, 0.05, 0.16) * smoothstep(0.55, 0.75, grain.g) * way) * dark;
          vec3 q = d * 74.0;
          float star = h31(floor(q));
          float twinkle = 0.6 + 0.4 * sin(uTime * (1.0 + fract(star * 31.0) * 2.4) + star * 900.0);
          float some = step(0.968 - way * 0.06, star) * smoothstep(0.4, 0.12, length(fract(q) - 0.5));
          float size = 0.5 + 0.8 * fract(star * 577.0);
          vec3 lit = mix(vec3(1.0, 0.82, 0.6), vec3(0.66, 0.84, 1.0), fract(star * 77.0)) * some * size * twinkle * dark;
          c += lit;

          // the sun: a bright disc, a ring that keeps the beat, and slow rays
          float disc = smoothstep(0.9905, 0.9925, s);
          vec3 side = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)));
          float turn = atan(dot(d, cross(uSun, side)), dot(d, side));
          float rays = 0.92 + 0.08 * sin(turn * 12.0 + uTime * 0.12);
          // orange when it is low, pale when it is high: orange over a blue sky only makes mud
          vec3 halo = mix(vec3(1.0, 0.52, 0.16), vec3(0.95, 0.96, 0.72), smoothstep(0.08, 0.42, here) * air);
          c = mix(c, halo, pow(max(s, 0.0), 30.0) * 0.55 * rays * (1.0 + uBeat * 0.3));
          c += vec3(1.0, 0.66, 0.24) * smoothstep(0.0055, 0.0, abs(s - 0.979 + uBeat * 0.002)) * 0.4;
          c = mix(c, mix(vec3(1.0, 0.72, 0.2), vec3(1.0, 0.97, 0.78), smoothstep(0.9925, 0.998, s)), disc);

          // seen from space, the planet wears a thin shell of air
          float loud = max(disc, max(0.34, max(step(0.9, max(c.r, max(c.g, c.b))), step(0.25, max(lit.r, lit.b)) * 0.9)));
          float t = -dot(cameraPosition, d);
          if (air < 0.9 && t > 0.0) {
            vec3 p = cameraPosition + d * t;
            float b = length(p), sunny = smoothstep(-0.55, 0.45, dot(p / b, uSun));
            float shell = exp(-max(b - ${(R + 0.5).toFixed(1)}, 0.0) / 2.5) * (1.0 - air);
            c += mix(vec3(0.3, 0.16, 0.66), mix(vec3(0.95, 0.42, 0.42), vec3(0.26, 0.74, 0.98), smoothstep(0.35, 0.8, sunny)), sunny) * shell * 0.85;
            loud = max(loud, 0.34 + shell * 0.4);
          }
          gl_FragColor = vec4(c, loud);
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(200, 3), m);
    mesh.frustumCulled = false;
    // last, so it only fills what nothing else covers
    mesh.renderOrder = 10;
    return mesh;
  }

  private cloud() {
    const r = dice(5);
    const shapes = [
      [[1.5, 0, 0, 0], [1.15, 1.5, -0.2, 0.1], [1, -1.45, -0.25, 0], [0.85, 0.5, 0.1, 1], [0.8, -0.5, 0.75, -0.2]],
      [[1.2, -0.8, 0, 0], [1.45, 0.6, 0.25, 0.2], [0.8, 2, -0.2, 0], [0.7, -2, -0.15, 0.2], [0.7, 0.3, -0.1, -1.1]],
    ];
    shapes.forEach((shape, k) => {
      const kit = new Kit();
      shape.forEach(([size, x, y, z]) => clump(kit, size, 0xfff6ea, { x, y, z, glow: 0 }, 0.86, 0.12));
      const g = tone(kit.geometry(), 0.7, 1.12, 0.08), each = 15;
      const m = new THREE.InstancedMesh(g, paint(), each);
      for (let i = 0; i < each; i++) {
        const y = 1 - (2 * (i + 0.25 + k * 0.5)) / each, a = i * 2.4 + k * 1.3 + r();
        const d = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
        const t = stand(d, new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5), R + 12.5 + r() * 5);
        t.scale(new THREE.Vector3(1.1 + r(), 0.62 + r() * 0.3, 1 + r() * 0.6));
        m.setMatrixAt(i, t);
      }
      m.frustumCulled = false;
      m.layers.enable(CASTS);
      this.clouds.add(m);
    });
  }

  dispose() { this.kept.forEach((o) => o.dispose()); light.uShadow.value = light.uMap.value = null; }

  /** Trees, rocks, houses and lamps, kept off roads, landmarks and water. */
  private plant() {
    const r = dice(11);
    const any = () => { const y = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s); };

    const palm = new Kit();
    palm.cyl(0.17, 0.25, 1, 0x9a6438, { rz: 0.1 }, 5).cyl(0.14, 0.17, 1, 0xb07a48, { x: -0.1, y: 0.97, rz: -0.04 }, 5).cyl(0.11, 0.14, 0.85, 0x9a6438, { x: -0.06, y: 1.95, rz: -0.14 }, 5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283 + (i % 2) * 0.2, green = i % 2 ? 0x74d64f : 0x2f9e4f;
      const leaf = (len: number, wide: number, out: number, y: number, rx: number) => palm.box(wide, 0.06, len, green, { y, x: 0.05 + Math.sin(a) * out, z: Math.cos(a) * out, ry: a, rx });
      leaf(1, 0.34, 0.45, 2.82, -0.12);
      leaf(1.05, 0.46, 1.3, 2.62, 0.55);
      leaf(0.6, 0.26, 1.82, 2.2, 1);
    }
    [[0.2, 0.05], [-0.1, 0.2], [0.02, -0.2]].forEach(([x, z]) => palm.ball(0.17, INK.marigold, { x, z, y: 2.6 }, 0));

    // broad shade trees, flat-topped flame trees, pines for the hills, thin cypresses, low bushes
    const broad = new Kit();
    broad.cyl(0.17, 0.3, 1.3, 0x7a4a35, {}, 5).rod(0.09, 0.9, 0x7a4a35, { x: 0.35, y: 1.35, rz: -0.7 }, 4).rod(0.08, 0.8, 0x7a4a35, { x: -0.32, y: 1.3, rz: 0.75 }, 4);
    clump(broad, 0.95, 0x5cc863, { y: 2.45 }); clump(broad, 0.78, 0x42ad58, { x: 0.85, y: 1.95, z: 0.1 }); clump(broad, 0.74, 0x3fa556, { x: -0.82, y: 1.9, z: 0.25 }); clump(broad, 0.6, 0x74d468, { x: 0.15, y: 2, z: 0.85 }); clump(broad, 0.55, 0x42ad58, { x: -0.1, y: 1.95, z: -0.85 });
    const flame = new Kit();
    flame.cyl(0.15, 0.27, 1.6, 0x6e4433, {}, 5).rod(0.08, 1.1, 0x6e4433, { x: 0.45, y: 1.75, rz: -0.95 }, 4).rod(0.08, 1.1, 0x6e4433, { x: -0.45, y: 1.75, rz: 0.95 }, 4);
    clump(flame, 1, 0xf5462c, { y: 2.45 }, 0.58); clump(flame, 0.85, 0xff6a35, { x: 1, y: 2.25, z: 0.2 }, 0.55); clump(flame, 0.8, 0xff3b52, { x: -1, y: 2.25, z: -0.15 }, 0.55); clump(flame, 0.6, 0xffa13a, { x: 0.1, y: 2.72, z: 0.45 }, 0.55);
    const pine = new Kit();
    pine.cyl(0.12, 0.19, 0.8, 0x5d3b34, {}, 5);
    [[1.05, 1.25, 0.6, 0x2f9468], [0.84, 1.15, 1.25, 0x38a46c], [0.6, 1.05, 1.9, 0x4cb876], [0.34, 0.8, 2.5, 0x7fdc92]].forEach(([r0, tall, y, col], i) => pine.add(new THREE.ConeGeometry(r0, tall, 7).translate(0, tall / 2, 0), col, { y, ry: i * 0.5 }));
    const thin = new Kit();
    thin.cyl(0.08, 0.12, 0.5, 0x5d3b34, {}, 4);
    clump(thin, 0.5, 0x35ab94, { y: 1.55 }, 2.3, 0.22);
    const bush = new Kit();
    clump(bush, 0.55, 0x56be60, { y: 0.32 }, 0.8); clump(bush, 0.4, 0x7ad668, { x: 0.5, y: 0.24, z: 0.15 }, 0.8); clump(bush, 0.36, 0x44aa5a, { x: -0.42, y: 0.22, z: -0.1 }, 0.8);
    const blossom = [[0.1, 0.72, 0.3], [-0.3, 0.55, 0.28], [0.55, 0.5, 0.35], [0.35, 0.66, -0.1], [-0.5, 0.42, 0.12], [0.02, 0.5, 0.52]];
    blossom.forEach(([x, y, z]) => bush.add(new THREE.OctahedronGeometry(0.1), 0xffffff, { x, y, z, glow: 0.35 }));

    const rock = new Kit();
    clump(rock, 0.62, 0xa79cba, { y: 0.22 }, 0.85, 0.5); clump(rock, 0.38, 0x8a80a2, { x: 0.62, y: 0.12, z: 0.1 }, 0.8, 0.5); clump(rock, 0.24, 0xb9afc8, { x: -0.45, y: 0.08, z: 0.42 }, 0.8, 0.5);
    const tuft = new Kit();
    [[0, 0, 0.5], [0.14, 0.9, 0.42], [-0.13, 2, 0.45], [0.04, 2.9, 0.36]].forEach(([x, ry, tall]) => tuft.add(new THREE.ConeGeometry(0.075, tall, 3).translate(0, tall / 2, 0), 0x74c94e, { x, z: Math.sin(ry * 3) * 0.12, ry, rz: x * 2.4 }));
    const flower = new Kit();
    [[0, 0, 0.46], [0.24, 0.12, 0.34], [-0.2, 0.2, 0.38], [0.04, -0.24, 0.3]].forEach(([x, z, y]) => flower.rod(0.02, y, 0x3f9a48, { x, z, y: y / 2 }, 3).add(new THREE.OctahedronGeometry(0.11), 0xffffff, { x, z, y, glow: 0.4 }));
    const reed = new Kit();
    [[0, 0, 1.1], [0.16, 0.1, 0.85], [-0.14, 0.12, 0.95], [0.05, -0.15, 0.75]].forEach(([x, z, y], i) => reed.rod(0.028, y, 0x5aa84e, { x, z, y: y / 2, rz: x * 0.5 }, 3).rod(0.06, 0.24, i % 2 ? 0x8a5230 : 0xa9683c, { x: x * 1.1, z, y }, 4));
    const shroom = new Kit();
    [[0, 0, 0.34, 0.2], [0.26, 0.1, 0.2, 0.13], [-0.18, 0.18, 0.24, 0.15]].forEach(([x, z, y, r0]) => shroom.cyl(0.045, 0.06, y, 0xe8dcff, { x, z, glow: 0.3 }, 4).add(new THREE.SphereGeometry(r0, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0x49e0e8, { x, z, y, glow: 0.95 }));
    const spark = new Kit().ball(0.075, 0xfff08a, { y: 1, glow: 1 }, 0).ball(0.06, 0xb8ff8a, { y: 1.5, x: 1.1, z: 0.4, glow: 1 }, 0).ball(0.06, 0xfff08a, { y: 0.7, x: -0.8, z: 0.9, glow: 1 }, 0);

    const lit = 0xffd873;
    const flat = new Kit();
    flat.block(2.2, 1.7, 2, INK.white).block(2.5, 0.18, 2.3, 0xe8d6c0, { y: 1.7 }).block(0.9, 0.7, 0.9, INK.white, { y: 1.88, x: -0.5 }).block(1.1, 0.12, 1.1, 0xe8d6c0, { y: 2.58, x: -0.5 }).cyl(0.26, 0.26, 0.44, 0x4a4466, { y: 1.88, x: 0.66, z: -0.4 }, 7)
      .block(0.5, 0.95, 0.08, 0x3a2440, { z: 1.01 }).block(0.9, 0.08, 0.5, 0xd98a5a, { z: 1.2, y: 1.1 }).block(0.42, 0.42, 0.08, lit, { z: 1.01, x: 0.72, y: 0.7, glow: 1 }).block(0.42, 0.42, 0.08, lit, { z: 1.01, x: -0.72, y: 0.7, glow: 1 }).block(0.08, 0.42, 0.42, lit, { x: 1.11, y: 0.7, glow: 1 }).block(0.08, 0.42, 0.42, lit, { x: -1.11, y: 0.7, glow: 1 });
    const gable = new Kit();
    gable.block(2, 1.45, 2.3, INK.white).block(0.5, 0.95, 0.08, 0x3a2440, { z: 1.16, x: -0.4 }).block(0.46, 0.42, 0.08, lit, { z: 1.16, x: 0.45, y: 0.62, glow: 1 }).block(0.08, 0.42, 0.42, lit, { x: 1.01, y: 0.62, z: -0.4, glow: 1 }).block(0.08, 0.42, 0.42, lit, { x: -1.01, y: 0.62, z: 0.3, glow: 1 }).block(0.3, 0.9, 0.3, 0xb98a80, { x: 0.62, y: 1.7, z: -0.6 });
    gable.box(1.5, 0.12, 2.7, 0xc65a48, { x: 0.62, y: 1.86, rz: -0.72 }).box(1.5, 0.12, 2.7, 0xa84a42, { x: -0.62, y: 1.86, rz: 0.72 });
    gable.add(new THREE.CylinderGeometry(0.02, 1.36, 0.94, 4).rotateY(Math.PI / 4).scale(1.02, 1, 0.02).translate(0, 1.92, 1.13), 0xf0e4d4);
    const lamp = new Kit();
    lamp.cyl(0.055, 0.1, 2.5, 0x8a7ac0, {}, 5).cyl(0.16, 0.2, 0.16, 0x6a5aa0, {}, 6).box(0.7, 0.07, 0.07, 0x8a7ac0, { y: 2.5, x: 0.3 }).add(new THREE.ConeGeometry(0.3, 0.2, 7), 0x8a7ac0, { y: 2.52, x: 0.62 }).ball(0.19, lit, { y: 2.34, x: 0.62, glow: 1 }, 0);

    type Where = { road: number; pad: number; size: [number, number]; solid?: number; sway?: number; low?: number; high?: number; tint?: number[]; only?: (d: THREE.Vector3) => boolean; thrown?: boolean; lamp?: number };
    const scatter = (g: THREE.BufferGeometry, n: number, o: Where) => {
      const m = new THREE.InstancedMesh(g, paint({ sway: o.sway, double: true }), n);
      let made = 0;
      for (let tries = 0; made < n && tries < n * 30; tries++) {
        const d = any();
        if (o.only && !o.only(d)) continue;
        if (this.list.some((p) => d.angleTo(p.up) * R < o.pad) || this.roadAt(d) < o.road) continue;
        const h = this.height(d);
        if (h > (o.high ?? 2) || h < (o.low ?? WATER)) continue;
        const s = o.size[0] + r() * (o.size[1] - o.size[0]);
        const t = stand(d, any(), R + h - 0.06);
        t.scale(new THREE.Vector3(s, s, s));
        m.setMatrixAt(made, t);
        if (o.tint) m.setColorAt(made, new THREE.Color(o.tint[Math.floor(r() * o.tint.length)]));
        if (o.solid) this.colliders.push({ dir: d, r: o.solid * s });
        if (o.lamp) this.lamps.push({ dir: d, r: o.lamp, power: 0.6 });
        made++;
      }
      m.count = made;
      m.frustumCulled = false;
      if (o.thrown !== false) m.layers.enable(CASTS);
      this.grows(m);
      this.group.add(m);
    };
    const leaves = [0xffffff, 0xe4ffd2, 0xfff2b8, 0xc8f0e4], dark = (d: THREE.Vector3) => d.dot(this.sun) < -0.12;
    const petals = [0xff5c9a, 0xffd24a, 0xc79bff, 0xffffff, 0xff8a4a];
    scatter(tone(palm.geometry(), 0.72), 80, { road: 2.6, pad: 9.5, size: [0.9, 1.45], solid: 0.4, sway: 0.012 });
    scatter(tone(broad.geometry()), 74, { road: 3, pad: 9.8, size: [0.8, 1.45], solid: 0.5, sway: 0.008, tint: leaves });
    scatter(tone(flame.geometry()), 30, { road: 3.2, pad: 10, size: [0.9, 1.4], solid: 0.45, sway: 0.008, tint: [0xffffff, 0xffe0c0, 0xffc8e4] });
    scatter(tone(pine.geometry(), 0.66), 64, { road: 2.8, pad: 9.5, size: [0.8, 1.6], solid: 0.45, sway: 0.006, low: 0.7, high: 5.6, tint: leaves });
    scatter(tone(thin.geometry()), 30, { road: 2.5, pad: 9.5, size: [0.8, 1.3], solid: 0.35, sway: 0.01, tint: leaves });
    scatter(tone(bush.geometry(), 0.66), 90, { road: 2.2, pad: 9, size: [0.6, 1.3], tint: [0xffffff, 0xffe0ee, 0xfff4b0, 0xd8f4ff] });
    scatter(tone(rock.geometry(), 0.6), 60, { road: 2.2, pad: 8, size: [0.6, 1.7], high: 9 });
    scatter(tone(flat.geometry(), 0.78, 1.06, 0.06), 18, { road: 3.4, pad: 11, size: [1, 1.35], solid: 1.6, lamp: 4.2, tint: [0xff8fb0, 0x7fdbe6, 0xffcf6a, 0xa8e08a, 0xc9b3ff, 0xffa477] });
    scatter(tone(gable.geometry(), 0.78, 1.06, 0.06), 14, { road: 3.4, pad: 11, size: [1, 1.4], solid: 1.6, lamp: 4.2, tint: [0xffffff, 0xffe2b0, 0xbfe8ff, 0xffc2d4] });
    scatter(tone(tuft.geometry(), 0.6, 1.2), 380, { road: 1.75, pad: 8.6, size: [0.7, 1.5], sway: 0.16, tint: leaves, thrown: false });
    scatter(flower.geometry(), 300, { road: 1.8, pad: 8.6, size: [0.8, 1.4], sway: 0.1, high: 1.6, tint: petals, thrown: false });
    scatter(reed.geometry(), 70, { road: 2, pad: 5, size: [0.8, 1.3], sway: 0.05, low: -0.62, high: -0.22, thrown: false });
    scatter(shroom.geometry(), 46, { road: 1.9, pad: 8.6, size: [0.8, 1.7], only: dark, thrown: false });
    scatter(spark.geometry(), 60, { road: 0, pad: 0, size: [0.9, 1.4], sway: 0.34, only: dark, thrown: false });

    // lamps stand along the roads, so the night side stays easy to follow
    const lamps: THREE.Matrix4[] = [];
    this.roads.forEach(([a, b, n]) => {
      const len = a.angleTo(b) * R, steps = Math.round(len / 7);
      for (let i = 1; i < steps; i++) {
        const side = i % 2 ? 1 : -1;
        const d = V().copy(a).applyAxisAngle(n, (i / steps) * a.angleTo(b)).addScaledVector(n, (side * 1.9) / R).normalize();
        if (this.list.some((p) => d.angleTo(p.up) * R < 7.5) || this.roadAt(d) < 1.6) continue;
        const f = V().crossVectors(n, d).multiplyScalar(-side);
        const t = stand(d, f, R + this.height(d) - 0.05);
        lamps.push(t);
        this.lamps.push({ dir: new THREE.Vector3(0.62, 0, 0).applyMatrix4(t).normalize(), r: 4.4, power: 0.95 });
      }
    });
    const lm = new THREE.InstancedMesh(lamp.geometry(), paint(), lamps.length);
    lamps.forEach((t, i) => lm.setMatrixAt(i, t));
    lm.frustumCulled = false;
    lm.layers.enable(CASTS);
    this.grows(lm);
    this.group.add(lm);
  }
}
