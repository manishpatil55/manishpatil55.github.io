import * as THREE from 'three';

/**
 * Draws a 3D scene the way three old computers might have.
 *
 * linux    every cell is one of the 95 ASCII characters, picked by matching the shape inside the cell
 * mac      one-bit black and white dither with ink outlines
 * windows  sixteen fixed colours, dithered
 */
export type Look = 'linux' | 'mac' | 'windows';

/** The 95 printable ASCII characters. The whole planet is written with these and nothing else. */
const GLYPHS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
const PER_ROW = 16;
/** A cell is sampled 2 across and 4 down, so eight numbers describe its shape. */
const SX = 2;
const SY = 4;

/** Letter sizes to choose from, in page pixels. */
const SIZES = [[4, 8], [5, 10], [6, 12], [8, 16]] as const;
export const SIZE_NAMES = ['tiny', 'small', 'medium', 'large'];

const quad = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const pickGlyph = /* glsl */ `
precision highp float;
precision highp int;
layout(location = 0) out vec4 outInk;
layout(location = 1) out vec4 outPaper;
uniform sampler2D tScene;
uniform sampler2D tShapes;
uniform ivec2 uGrid;
uniform float uSweep;
uniform float uTime;
uniform float uVeil;
uniform vec2 uCell;
uniform vec4 uRipples[6];

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float top(vec3 c) { return max(c.r, max(c.g, c.b)); }
float lum(vec3 c) { return dot(c, vec3(0.32, 0.5, 0.18)); }

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  vec2 mid = vec2(cell) + 0.5;
  vec2 push = vec2(0.0);
  float glow = 0.0;
  for (int i = 0; i < 6; i++) {
    if (uRipples[i].w <= 0.0) continue;
    vec2 d = (mid - uRipples[i].xy) * uCell / uCell.y;
    float r = length(d), age = uRipples[i].z;
    float ring = exp(-pow((r - age * 30.0) / 2.2, 2.0)) * uRipples[i].w * exp(-age * 2.0);
    push += d / max(r, 0.001) * ring * 1.6;
    glow += ring;
  }
  ivec2 at = clamp(cell - ivec2(round(push)), ivec2(0), uGrid - 1);
  ivec2 base = at * ivec2(${SX}, ${SY});

  vec3 s[8];
  float l[8];
  float lo = 9.0, hi = 0.0, loud = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 px = texelFetch(tScene, base + ivec2(i % 2, 3 - i / 2), 0);
    s[i] = px.rgb;
    loud += px.a / 8.0;
    l[i] = lum(s[i]);
    lo = min(lo, l[i]); hi = max(hi, l[i]);
  }
  float edge = smoothstep(0.16, 0.5, (hi - lo) / (hi + 0.06));

  // how dark each eighth of a cell should look; sky and ground carry a low alpha, which keeps their letters light
  float jitter = (hash(vec2(at)) - 0.5) * 0.14;
  vec4 a, b;
  for (int i = 0; i < 8; i++) {
    float flatTone = l[i] < 0.012 ? 0.0 : 0.1 + 0.84 * clamp((pow(l[i], 1.05) * 1.12 + jitter) * loud, 0.0, 1.0);
    float shape = (l[i] - lo) / max(hi - lo, 0.001) * clamp(hi * 1.5 + 0.12, 0.0, 1.0);
    float v = mix(flatTone, shape, edge);
    if (i < 4) a[i] = v; else b[i - 4] = v;
  }

  // along an outline the shape decides; in a plain area any letter of the right weight will do, so none forms stripes
  int slot = 0;
  float least = 1e9;
  for (int i = 0; i < ${GLYPHS.length}; i++) {
    vec4 da = a - texelFetch(tShapes, ivec2(i, 0), 0), db = b - texelFetch(tShapes, ivec2(i, 1), 0);
    float weight = (dot(da, vec4(1.0)) + dot(db, vec4(1.0))) / 8.0;
    float c = mix(weight * weight * 14.0 + (dot(da, da) + dot(db, db)) * 0.12 + hash(vec2(at) * 1.37 + float(i) * 0.731) * 0.42, dot(da, da) + dot(db, db), edge);
    if (c < least) { least = c; slot = i; }
  }

  // letter and background colours come from the lighter and darker parts of the cell
  vec3 ink = vec3(0.0), paper = vec3(0.0);
  float wi = 0.0, wp = 0.0;
  for (int i = 0; i < 8; i++) {
    float w = smoothstep(lo - 0.01, hi + 0.01, l[i]);
    ink += s[i] * w * w; wi += w * w;
    paper += s[i] * (1.0 - w) * (1.0 - w); wp += (1.0 - w) * (1.0 - w);
  }
  ink /= max(wi, 0.001);
  paper /= max(wp, 0.001);

  float t = top(ink);
  vec3 bright = ink / max(t, 0.001) * clamp(pow(t, 0.72) * 1.22, 0.0, 1.0);
  // the sky is the quietest thing there is: its letters sit softly on a ground of nearly their own colour
  vec3 back = paper * mix(mix(mix(0.6, 0.3, loud), 0.9, smoothstep(0.42, 0.35, loud)), 0.42, edge);
  // letters in the sky and on the ground sit back, so whatever stands there comes forward
  bright = mix(back, bright, mix(mix(0.5, 1.0, smoothstep(0.3, 0.95, loud)), 1.0, max(edge, smoothstep(0.5, 0.8, t))));
  bright = mix(bright, vec3(1.0), clamp(glow, 0.0, 0.75));

  // on the title screen a line of light crosses now and then, and every letter it touches is dealt again
  float line = mid.x / float(uGrid.x) + (hash(vec2(3.0, cell.y)) - 0.5) * 0.05;
  float front = uSweep > -0.5 ? exp(-pow((line - uSweep) * 34.0, 2.0)) * step(0.03, hi) * smoothstep(0.4, 0.7, loud) : 0.0;
  if (front > 0.12) slot = 1 + int(hash(vec2(cell) + floor(uTime * 24.0)) * 93.0);
  bright = mix(bright, vec3(1.0, 0.9, 0.62), front * 0.85);
  back += ink * (glow * 0.3 + front * 0.3);

  if (uVeil > 0.0) {
    float h = hash(vec2(cell) + 7.0);
    float cover = smoothstep(h, h + 0.12, uVeil * 1.12);
    if (cover > 0.0) {
      float beat = floor(uTime * 12.0 + h * 9.0);
      slot = 1 + int(hash(vec2(cell) + beat) * 93.0);
      float k = hash(vec2(cell.yx) + 3.0);
      vec3 tint = k < 0.4 ? vec3(1.0, 0.69, 0.0) : k < 0.7 ? vec3(1.0, 0.24, 0.5) : vec3(0.22, 0.78, 0.85);
      bright = mix(bright, tint * (0.25 + 0.75 * step(0.86, hash(vec2(cell) + beat + 5.0))), cover);
      back = mix(back, vec3(0.05, 0.04, 0.11), cover);
    }
  }
  outInk = vec4(bright, float(slot) / 255.0);
  outPaper = vec4(back, 1.0);
}`;

const show = /* glsl */ `
precision highp float;
precision highp int;
out vec4 outColor;
uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform sampler2D tInk;
uniform sampler2D tPaper;
uniform sampler2D tAtlas;
uniform ivec2 uGrid;
uniform ivec2 uCellPx;
uniform vec2 uSize;
uniform vec2 uLow;
uniform float uPixel;
uniform int uLook;
uniform float uVeil;
uniform vec2 uNearFar;
uniform float uTime;
uniform int uTint;

const int B[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
float bayer4(ivec2 p) { return (float(B[(p.x & 3) + (p.y & 3) * 4]) + 0.5) / 16.0; }
float bayer8(ivec2 p) { return bayer4(p >> 1) * 0.0625 * 4.0 * 0.25 + bayer4(p) * 0.9375 + 0.0; }
float lum(vec3 c) { return dot(c, vec3(0.32, 0.5, 0.18)); }
float far(ivec2 p) {
  float z = texelFetch(tDepth, clamp(p, ivec2(0), ivec2(uLow) - 1), 0).r * 2.0 - 1.0;
  return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
}
const vec3 VGA[16] = vec3[16](
  vec3(0.0), vec3(0.0, 0.0, 0.5), vec3(0.0, 0.5, 0.0), vec3(0.0, 0.5, 0.5), vec3(0.5, 0.0, 0.0), vec3(0.5, 0.0, 0.5), vec3(0.5, 0.5, 0.0), vec3(0.75),
  vec3(0.5), vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0), vec3(0.0, 1.0, 1.0), vec3(1.0, 0.0, 0.0), vec3(1.0, 0.0, 1.0), vec3(1.0, 1.0, 0.0), vec3(1.0));

void main() {
  ivec2 px = ivec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  if (uLook == 0) {
    ivec2 cell = px / uCellPx;
    ivec2 in_ = px - cell * uCellPx;
    ivec2 at = ivec2(cell.x, uGrid.y - 1 - cell.y);
    vec4 ink = texelFetch(tInk, at, 0);
    vec3 paper = texelFetch(tPaper, at, 0).rgb;
    int g = int(ink.a * 255.0 + 0.5);
    float on = texelFetch(tAtlas, ivec2(g % ${PER_ROW}, g / ${PER_ROW}) * uCellPx + in_, 0).r;
    if (uTint > 0) {
      // an old one-colour tube: brightness is all that is left, and the brightest letters burn towards white
      vec3 glass = uTint == 1 ? vec3(0.16, 1.0, 0.4) : vec3(1.0, 0.62, 0.08);
      float v = max(ink.r, max(ink.g, ink.b)) * 0.45 + lum(ink.rgb) * 0.75;
      ink.rgb = glass * v + vec3(0.55) * smoothstep(0.75, 1.15, v);
      paper = glass * (0.02 + lum(paper) * 0.32);
    }
    outColor = vec4(mix(paper, ink.rgb, on), 1.0);
    return;
  }
  ivec2 p = ivec2(vec2(px) / uPixel);
  ivec2 q = ivec2(p.x, int(uLow.y) - 1 - p.y);
  vec4 px4 = texelFetch(tScene, clamp(q, ivec2(0), ivec2(uLow) - 1), 0);
  vec3 c = px4.rgb;
  float d = bayer4(p);
  float z = far(q);
  float jump = max(abs(far(q + ivec2(1, 0)) - z), abs(far(q - ivec2(0, 1)) - z));
  bool edge = jump > 0.35 + z * 0.045 && z < 180.0;
  if (uLook == 1) {
    // things on the ground get more light than the ground and sky, so they stand out in two colours
    float v = (pow(lum(c), 0.72) * 1.42 - 0.08) * mix(0.42, 1.0, smoothstep(0.3, 0.95, px4.a));
    float on = step(d, v);
    if (edge) on = v < 0.3 ? 1.0 : 0.0;
    on *= step(uVeil * 1.05, bayer4(p >> 2) + 0.02 + 0.0);
    outColor = vec4(mix(vec3(0.07, 0.07, 0.08), vec3(0.93, 0.94, 0.9), on), 1.0);
    return;
  }
  vec3 w = clamp(mix(vec3(lum(c)), pow(c, vec3(0.85)), 1.3) * 1.15 + (d - 0.5) * 0.34, 0.0, 1.0);
  float least = 9.0;
  vec3 best = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    vec3 e = (VGA[i] - w) * vec3(0.9, 1.1, 0.75);
    float m = dot(e, e);
    if (m < least) { least = m; best = VGA[i]; }
  }
  if (edge) best = vec3(0.0);
  if (uVeil > 0.0 && bayer4(p >> 2) < uVeil * 1.05) best = vec3(0.0, 0.5, 0.5);
  outColor = vec4(best, 1.0);
}`;

export class Screen {
  readonly renderer: THREE.WebGLRenderer;
  look: Look = 'linux';
  /** 0 shows the world, 1 hides it behind noise. */
  veil = 0;
  /** How far across the page the title's line of light is, or -1 for none. */
  sweep = -1;
  /** Letter colours: 0 all of them, 1 a green screen, 2 an amber one. Only the ASCII look has letters to colour. */
  tint = 0;
  /** Which letter size, as an index into SIZES. */
  size = -1;
  cols = 0;
  rows = 0;
  cw = 8;
  ch = 14;
  aspect = 1;
  private low: THREE.WebGLRenderTarget;
  private grid: THREE.WebGLRenderTarget;
  private atlas = new THREE.Texture();
  private pick: THREE.ShaderMaterial;
  private final: THREE.ShaderMaterial;
  private flat = new THREE.Scene();
  private mesh: THREE.Mesh;
  private eye = new THREE.OrthographicCamera();
  private ripples = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0));
  private next = 0;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private shown: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; time: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = true;
    this.low = new THREE.WebGLRenderTarget(4, 4, { samples: 4, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.low.depthTexture = new THREE.DepthTexture(4, 4);
    this.grid = new THREE.WebGLRenderTarget(4, 4, { count: 2, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const common = { vertexShader: quad, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false };
    this.pick = new THREE.ShaderMaterial({
      ...common, fragmentShader: pickGlyph,
      uniforms: {
        tScene: { value: this.low.texture }, tShapes: { value: null }, uGrid: { value: new THREE.Vector2() }, uSweep: { value: -1 },
        uTime: { value: 0 }, uVeil: { value: 0 }, uCell: { value: new THREE.Vector2(8, 14) }, uRipples: { value: this.ripples },
      },
    });
    this.final = new THREE.ShaderMaterial({
      ...common, fragmentShader: show,
      uniforms: {
        tScene: { value: this.low.texture }, tDepth: { value: this.low.depthTexture }, tInk: { value: this.grid.textures[0] }, tPaper: { value: this.grid.textures[1] },
        tAtlas: { value: null }, uGrid: { value: new THREE.Vector2() }, uCellPx: { value: new THREE.Vector2(8, 14) }, uSize: { value: new THREE.Vector2() },
        uLow: { value: new THREE.Vector2() }, uPixel: { value: 2 }, uLook: { value: 0 }, uVeil: { value: 0 }, uNearFar: { value: new THREE.Vector2(0.1, 500) }, uTime: { value: 0 }, uTint: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.pick);
    this.mesh.frustumCulled = false;
    this.flat.add(this.mesh);
  }

  static async fonts() {
    await Promise.all([
      document.fonts.load('600 14px "JetBrains Mono Variable"'),
    ]).catch(() => undefined);
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    const phone = Math.min(w, h) < 560;
    // coarse screens and very large windows need slightly larger letters to stay legible
    if (this.size < 0) this.size = phone ? 1 : dpr < 1.5 || w > 1900 ? 2 : 1;
    const [cw, ch] = SIZES[this.size].map((v) => (phone ? v * 0.87 : v));
    this.renderer.setPixelRatio(1);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    this.renderer.setSize(pw, ph, false);
    const cx = Math.max(4, Math.round(cw * dpr)), cy = Math.max(8, Math.round(ch * dpr));
    this.cw = cx / dpr;
    this.ch = cy / dpr;
    this.cols = Math.ceil(pw / cx);
    this.rows = Math.ceil(ph / cy);
    this.draw(cx, cy);
    this.grid.setSize(this.cols, this.rows);
    const f = this.final.uniforms;
    f.uSize.value.set(pw, ph);
    f.uCellPx.value.set(cx, cy);
    f.uGrid.value.set(this.cols, this.rows);
    this.pick.uniforms.uGrid.value.set(this.cols, this.rows);
    this.pick.uniforms.uCell.value.set(cx, cy);
    this.setLook(this.look);
  }

  /** Larger or smaller letters. */
  resizeLetters(by: number) {
    this.size = Math.max(0, Math.min(SIZES.length - 1, this.size + by));
    this.resize(this.w, this.h, this.dpr);
  }

  setLook(look: Look) {
    this.look = look;
    const f = this.final.uniforms;
    const pw = f.uSize.value.x, ph = f.uSize.value.y;
    let lw = this.cols * SX, lh = this.rows * SY;
    this.aspect = (this.cols * f.uCellPx.value.x) / (this.rows * f.uCellPx.value.y);
    if (look !== 'linux') {
      const pixel = Math.max(1, Math.round((look === 'mac' ? 2 : 3) * (ph / this.h)));
      f.uPixel.value = pixel;
      lw = Math.ceil(pw / pixel);
      lh = Math.ceil(ph / pixel);
      this.aspect = lw / lh;
    }
    this.low.setSize(lw, lh);
    f.uLow.value.set(lw, lh);
    f.uLook.value = look === 'linux' ? 0 : look === 'mac' ? 1 : 2;
  }

  /** A ring that spreads through the letters from a point on the page. */
  ripple(x: number, y: number, strength = 1) {
    this.ripples[this.next].set(x / this.cw, this.rows - y / this.ch, 0, strength);
    this.next = (this.next + 1) % this.ripples.length;
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number, dt: number) {
    const r = this.renderer;
    this.shown = { scene, camera, time };
    this.ripples.forEach((v) => { v.z += dt; if (v.z > 3) v.w = 0; });
    this.final.uniforms.uNearFar.value.set(camera.near, camera.far);
    r.setRenderTarget(this.low);
    r.render(scene, camera);
    if (this.look === 'linux') {
      this.pick.uniforms.uTime.value = time;
      this.pick.uniforms.uVeil.value = this.veil;
      this.pick.uniforms.uSweep.value = this.sweep;
      this.mesh.material = this.pick;
      r.setRenderTarget(this.grid);
      r.render(this.flat, this.eye);
    }
    this.final.uniforms.uTime.value = time;
    this.final.uniforms.uVeil.value = this.veil;
    this.final.uniforms.uTint.value = this.tint;
    this.mesh.material = this.final;
    r.setRenderTarget(null);
    r.render(this.flat, this.eye);
  }

  /**
   * A copy of the view as it is now. The canvas itself is empty again as soon as the page has shown it, so this draws
   * once more and copies straight away.
   */
  still() {
    const from = this.renderer.domElement, to = document.createElement('canvas');
    if (this.shown) this.render(this.shown.scene, this.shown.camera, this.shown.time, 0);
    to.width = from.width;
    to.height = from.height;
    to.getContext('2d')!.drawImage(from, 0, 0);
    return to;
  }

  /** The view as plain text, one line for each row of letters. The other two computers have none, so it is written out for them. */
  text(): string {
    if (!this.shown) return '';
    const look = this.look, { scene, camera, time } = this.shown;
    if (look !== 'linux') { this.setLook('linux'); this.render(scene, camera, time, 0); }
    const cells = new Uint8Array(this.cols * this.rows * 4), rows: string[] = [];
    this.renderer.readRenderTargetPixels(this.grid, 0, 0, this.cols, this.rows, cells);
    for (let y = this.rows - 1; y >= 0; y--) {
      let row = '';
      for (let x = 0; x < this.cols; x++) row += GLYPHS[cells[(y * this.cols + x) * 4 + 3]] ?? ' ';
      rows.push(row.trimEnd());
    }
    if (look !== 'linux') { this.setLook(look); this.render(scene, camera, time, 0); }
    return rows.join('\n');
  }

  /** Paints every character once, then measures how much ink falls in each eighth of a cell. */
  private draw(cx: number, cy: number) {
    const n = GLYPHS.length;
    const canvas = document.createElement('canvas');
    canvas.width = cx * PER_ROW;
    canvas.height = cy * Math.ceil(n / PER_ROW);
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    c.fillStyle = '#000';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.font = `600 ${cy * 0.9}px "JetBrains Mono Variable", ui-monospace, monospace`;
    GLYPHS.forEach((text, i) => {
      const x = (i % PER_ROW) * cx, y = Math.floor(i / PER_ROW) * cy;
      c.save();
      c.beginPath();
      c.rect(x, y, cx, cy);
      c.clip();
      c.translate(x + cx / 2, y + cy * 0.77);
      c.scale(Math.min(1, (cx * 1.02) / Math.max(1, c.measureText(text).width)), 1);
      c.fillText(text, 0, 0);
      c.restore();
    });
    const data = c.getImageData(0, 0, canvas.width, canvas.height).data;
    const shapes = new Float32Array(n * 8);
    let most = 0;
    for (let i = 0; i < n; i++) {
      const x0 = (i % PER_ROW) * cx, y0 = Math.floor(i / PER_ROW) * cy;
      for (let k = 0; k < 8; k++) {
        const sx = k % 2, sy = Math.floor(k / 2);
        let sum = 0, area = 0;
        for (let y = Math.floor((sy * cy) / 4); y < Math.floor(((sy + 1) * cy) / 4); y++) {
          for (let x = Math.floor((sx * cx) / 2); x < Math.floor(((sx + 1) * cx) / 2); x++) { sum += data[((y0 + y) * canvas.width + x0 + x) * 4]; area++; }
        }
        const v = sum / Math.max(1, area) / 255;
        shapes[(k < 4 ? i : n + i) * 4 + (k % 4)] = v;
        most = Math.max(most, v);
      }
    }
    for (let i = 0; i < shapes.length; i++) shapes[i] = Math.min(1, (shapes[i] / most) * 1.12);
    this.atlas.dispose();
    this.atlas = new THREE.CanvasTexture(canvas);
    this.atlas.flipY = false;
    this.atlas.generateMipmaps = false;
    this.atlas.minFilter = this.atlas.magFilter = THREE.NearestFilter;
    this.final.uniforms.tAtlas.value = this.atlas;
    const tex = new THREE.DataTexture(shapes, n, 2, THREE.RGBAFormat, THREE.FloatType);
    tex.needsUpdate = true;
    (this.pick.uniforms.tShapes.value as THREE.Texture | null)?.dispose();
    this.pick.uniforms.tShapes.value = tex;
  }

  dispose() {
    this.low.dispose();
    this.grid.dispose();
    this.atlas.dispose();
    this.pick.dispose();
    this.final.dispose();
    this.renderer.dispose();
  }
}
