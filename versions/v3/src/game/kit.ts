import * as THREE from 'three';

/** Truck-art colours, used for everything in the world and on the page. */
export const INK = {
  marigold: 0xffb000, rani: 0xff3d7f, peacock: 0x39c7d9, parrot: 0x3fbf5f, indigo: 0x14122b, violet: 0x6a4ce0, cream: 0xfff0cf,
  leaf: 0x2f9e4f, dark: 0x43336b, wood: 0x9a5a34, stone: 0x8f8aa6, white: 0xffffff, red: 0xf0452f, skin: 0xc4885c, hair: 0x7a55a8, denim: 0x4a63d8, teal: 0x138a8f, sand: 0xe0a458,
};

/** Light shared by every surface in the world. */
export const light = {
  uSun: { value: new THREE.Vector3(1, 0, 0) },
  uMoon: { value: new THREE.Vector3(-1, 0, 0) },
  uTime: { value: 0 },
  uFog: { value: 1 },
  uBeat: { value: 0 },
  /** What the sun (or on the night side, the moon) can see, and how to look a spot up in it. */
  uShadow: { value: null as THREE.Texture | null },
  uShadowAt: { value: new THREE.Matrix4() },
  /** 1 while the shadows are the sun's, 0 while they are the moon's. */
  uKey: { value: 1 },
  /** Painted once on the planet: road, dashes, dirt round the foot of things, lamplight. */
  uMap: { value: null as THREE.Texture | null },
  /** Where the player's feet would touch the ground, and how wide the soft shadow there is. Zero width for none. */
  uFeet: { value: new THREE.Vector4(0, 0, 0, 0) },
};

/** Meshes on this layer cast shadows. */
export const CASTS = 1;

export const shade = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uMoon;
uniform float uTime;
uniform float uFog;
uniform float uBeat;
uniform highp sampler2DShadow uShadow;
uniform mat4 uShadowAt;
uniform float uKey;
uniform samplerCube uMap;
uniform vec4 uFeet;
/** The colour far things fade into: the same as the sky low down in that direction. */
vec3 airAt(vec3 d, float here) {
  float s = dot(d, uSun);
  vec3 c = mix(vec3(0.115, 0.075, 0.27), vec3(0.34, 0.72, 0.86), smoothstep(-0.28, 0.34, here));
  float dusk = smoothstep(0.36, 0.0, abs(here - 0.02)) * (0.3 + 0.7 * smoothstep(-0.4, 0.9, s));
  return mix(c, mix(vec3(0.72, 0.16, 0.42), vec3(1.0, 0.56, 0.18), smoothstep(0.2, 0.95, s)), dusk * 0.75);
}
vec3 lightUp(vec3 base, vec3 n, vec3 wp, float glow) {
  vec3 up = normalize(wp);
  float here = dot(up, uSun);
  float day = smoothstep(-0.3, 0.3, here);
  vec4 sh = uShadowAt * vec4(wp + n * 0.1, 1.0);
  float open = 1.0;
  if (all(greaterThan(sh.xy, vec2(0.002))) && all(lessThan(sh.xy, vec2(0.998)))) open = texture(uShadow, vec3(sh.xy, sh.z - 0.0012));
  float sun = max(dot(n, uSun) * 0.94 + 0.06, 0.0) * smoothstep(-0.14, 0.16, here) * mix(1.0, open, uKey);
  float moon = max(dot(n, uMoon), 0.0) * smoothstep(0.06, 0.42, dot(up, uMoon)) * mix(open, 1.0, uKey);
  vec3 gap = cameraPosition - wp;
  float far = length(gap);
  vec3 view = gap / far;
  float face = max(dot(n, view), 0.0);
  float rim = pow(1.0 - face, 3.0);
  float tilt = dot(n, up) * 0.5 + 0.5;
  vec3 soft = mix(mix(vec3(0.24, 0.19, 0.4), vec3(0.42, 0.42, 0.74), tilt), mix(vec3(0.42, 0.42, 0.42), vec3(0.56, 0.63, 0.74), tilt), day);
  vec3 warm = mix(vec3(1.12, 0.56, 0.3), vec3(1.0, 0.9, 0.68), smoothstep(0.02, 0.5, here));
  float lamp = textureLod(uMap, up, 0.0).a * (1.0 - day * 0.85) * smoothstep(5.0, 1.0, length(wp) - 37.6);
  vec3 c = base * (soft * (1.4 - 0.4 * uFog) + warm * sun * (1.25 - 0.3 * uFog) + vec3(0.36, 0.46, 0.78) * moon * 0.62 + vec3(0.2, 0.19, 0.2) * face * uFog + vec3(1.25, 0.74, 0.3) * lamp);
  c += (base * 0.5 + 0.12) * rim * mix(vec3(0.3, 0.26, 0.7), mix(vec3(0.34, 0.6, 0.72), warm, sun), day) * 0.5;
  c = mix(c, base * 1.12, glow);
  return mix(c, airAt(-view, dot(normalize(cameraPosition), uSun)), uFog * smoothstep(9.0, 52.0, far) * 0.6 * (1.0 - glow * 0.75));
}`;

const vertex = /* glsl */ `
attribute vec4 aCol;
varying vec4 vCol;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
uniform float uSway;
uniform float uTime;
void main() {
  vCol = aCol;
  vUv = uv;
  vec4 p = vec4(position, 1.0);
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
    #ifdef USE_INSTANCING_COLOR
      vCol.rgb *= instanceColor;
    #endif
  #endif
  vec4 w = m * p;
  if (uSway > 0.0) w.xyz += normalize((m * vec4(1.0, 0.0, 0.0, 0.0)).xyz) * sin(uTime * 1.7 + w.x + w.z) * uSway * position.y * position.y;
  vN = normalize(mat3(m) * normal);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragment = /* glsl */ `
varying vec4 vCol;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
uniform float uFlash;
uniform vec3 uTint;
#ifdef PICTURE
uniform sampler2D tMap;
uniform float uGlow;
#endif
${shade}
void main() {
  vec3 base = vCol.rgb;
  float glow = max(vCol.a, 0.0);
  float loud = vCol.a < -0.5 ? 0.6 : 1.0;
  #ifdef PICTURE
    vec4 t = texture2D(tMap, vUv);
    if (t.a < 0.4) discard;
    base = t.rgb;
    glow = uGlow;
  #endif
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  #ifndef PICTURE
    // anything that comes between the camera and the player thins out
    vec3 gap = vW - cameraPosition;
    float far = length(gap);
    if (uFog > 0.9 && far < 6.2) {
      float hide = smoothstep(6.2, 4.4, far) * smoothstep(0.84, 0.95, dot(gap / far, -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])));
      if (fract(dot(floor(gl_FragCoord.xy), vec2(0.7548777, 0.5698403))) < hide * 0.86) discard;
    }
  #endif
  vec3 c = lightUp(base * uTint, n, vW, glow);
  gl_FragColor = vec4(mix(c, vec3(1.0), uFlash), loud);
}`;

export type Paint = THREE.ShaderMaterial;

/** Draws nothing but depth, for the shadow picture. */
export const caster = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, colorWrite: false,
  vertexShader: /* glsl */ `void main() {
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = modelMatrix * instanceMatrix;
    #endif
    gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
  }`,
  fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
});

export function paint(o: { map?: THREE.Texture; glow?: number; sway?: number; double?: boolean } = {}): Paint {
  return new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment,
    defines: o.map ? { PICTURE: 1 } : {},
    side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { ...light, uSway: { value: o.sway ?? 0 }, uFlash: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, ...(o.map ? { tMap: { value: o.map }, uGlow: { value: o.glow ?? 0.85 } } : {}) },
  });
}

export type Spot = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; glow?: number; s?: number };

const M = new THREE.Matrix4();
const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const P = new THREE.Vector3();
const S = new THREE.Vector3();
const COL = new THREE.Color();

/** Collects simple coloured solids into one mesh. */
export class Kit {
  /** Everything added after this is set is placed relative to it. */
  base = new THREE.Matrix4();
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];

  add(g: THREE.BufferGeometry, color: number, o: Spot = {}) {
    const flat = g.index ? g.toNonIndexed() : g;
    M.compose(P.set(o.x ?? 0, o.y ?? 0, o.z ?? 0), Q.setFromEuler(E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), S.setScalar(o.s ?? 1)).premultiply(this.base);
    flat.applyMatrix4(M);
    flat.computeVertexNormals();
    COL.setHex(color);
    const p = flat.attributes.position.array, n = flat.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      this.pos.push(p[i], p[i + 1], p[i + 2]);
      this.nor.push(n[i], n[i + 1], n[i + 2]);
      this.col.push(COL.r, COL.g, COL.b, o.glow ?? 0);
    }
    return this;
  }
  box(w: number, h: number, d: number, color: number, o: Spot = {}) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  /** Standing on its base instead of centred. */
  block(w: number, h: number, d: number, color: number, o: Spot = {}) { return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), color, o); }
  cyl(top: number, bottom: number, h: number, color: number, o: Spot = {}, sides = 8) { return this.add(new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0), color, o); }
  rod(r: number, h: number, color: number, o: Spot = {}, sides = 6) { return this.add(new THREE.CylinderGeometry(r, r, h, sides), color, o); }
  ball(r: number, color: number, o: Spot = {}, detail = 1) { return this.add(new THREE.IcosahedronGeometry(r, detail), color, o); }
  dome(r: number, color: number, o: Spot = {}, cut = 0.5) { return this.add(new THREE.SphereGeometry(r, 12, 7, 0, Math.PI * 2, 0, Math.PI * cut), color, o); }
  ring(r: number, tube: number, color: number, o: Spot = {}, arc = Math.PI * 2) { return this.add(new THREE.TorusGeometry(r, tube, 5, 16, arc), color, o); }

  /** A flat floor that follows the planet's curve. Floors use lighter letters than the things on them. */
  floor(r: number, color: number, lift = 0.05) { return this.add(new THREE.SphereGeometry(36 + lift, 30, 5, 0, Math.PI * 2, 0, r / 36).translate(0, -36, 0), color, { glow: -1 }); }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((this.pos.length / 3) * 2), 2));
    return g;
  }
  mesh(m: Paint = plain()) { const mesh = new THREE.Mesh(this.geometry(), m); mesh.layers.enable(CASTS); return mesh; }
}

let shared: Paint | undefined;
export const plain = () => (shared ??= paint({ double: true }));

/** A flat picture that glows, for signs and screens. */
export function picture(w: number, h: number, map: THREE.Texture, glow = 0.85) {
  const g = new THREE.PlaneGeometry(w, h);
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(new Float32Array(16).fill(1), 4));
  return new THREE.Mesh(g, paint({ map, glow, double: true }));
}

/** A canvas you can draw on that shows up in the world. */
export function board(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  draw(c, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.NoColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  return { map, canvas, c, redraw(next: typeof draw) { c.clearRect(0, 0, w, h); next(c, w, h); map.needsUpdate = true; } };
}

export function sign(text: string, ink: string, back: string, w = 256, h = 72) {
  return board(w, h, (c) => {
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = ink;
    c.lineWidth = 6;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `800 ${h * 0.68}px "Anek Latin Variable", sans-serif`;
    c.fillText(text, w / 2, h * 0.56, w - 28);
  });
}

export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
