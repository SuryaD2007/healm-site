// The studio for scripts/render-cuff.mjs --renders (homepage v4, Task 16): the Cuff shot like a brand shoot, from the
// same model the page draws (src/lib/cuff3d/model.ts), into one 4:5 frame on the night ground. Query string:
//   ?finish=gold&size=pro&shot=front|display|sensor[&samples=96]
// plus look-development overrides (elev, turn, width, aperture, exposure...; see `num` below).
// Sets window.__png to the finished frame (a PNG data URL) and the title to "studio-ready", or "studio-failed: ...".
//
// How the frame is made:
//   - The pose: the Cuff lies on the floor, its face (the tick ring, the display) toward the camera, as a bangle rests on
//     a table. Every render uses one light and one grade; the front renders also share one camera and one scale.
//   - The light: a dark studio, the walls in the night's green, with softboxes (a warm key overhead, a long strip above,
//     two rim strips and a long light behind, a low bounce card in front), prefiltered into an environment map. The
//     metal reflects nothing else, so its reflections are those of a real studio, and the light behind draws a fine
//     line along the band's top edge that keeps even the black finish's outline on the night.
//   - The floor: the night itself, with a soft pool of light around the Cuff and a contact shadow baked from below (how
//     close the Cuff comes to each point of the floor, blurred: a dark line where it touches, a soft falloff around
//     it). The floor's light and shadow fade to exactly #0D1F22 well inside the frame.
//   - The lens: thin-lens depth of field and anti-aliasing by accumulation. Every sample moves the camera to another
//     point of the aperture (a Vogel disc) and shears the frustum so the focus plane stays put, with a sub-pixel jitter;
//     the samples are averaged in linear light.
//   - One grade for every render: the Cuff is tone-mapped (Khronos PBR Neutral, made for products: the gold stays its
//     own color) and graded the same way (slightly less saturated, a touch of warmth in the highlights, the darkest
//     metal kept in the night's green); the floor is not, so the night stays the page's own color.
import {
  BackSide,
  Box3,
  CanvasTexture,
  Color,
  DataTexture,
  DoubleSide,
  FloatType,
  Group,
  HalfFloatType,
  InstancedMesh,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  SRGBColorSpace,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
  DataUtils,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { buildCuff, displayBits } from '../src/lib/cuff3d/model';
import { SIZES, isFinish, isSize } from '../src/lib/cuff3d/options';

const q = new URLSearchParams(location.search);
const num = (key: string, fallback: number) => (q.has(key) ? Number(q.get(key)) : fallback);
const finish = isFinish(q.get('finish')) ? (q.get('finish') as 'gold') : 'gold';
const size = isSize(q.get('size')) ? (q.get('size') as 'pro') : 'pro';
const shot = (['front', 'display', 'sensor'] as const).find((s) => s === q.get('shot')) ?? 'front';
const SAMPLES = Math.max(1, Math.round(num('samples', 96)));
const width = SIZES[size];

// ---------------------------------------------------------------------------------------------------------------
// Color: the night ground (src/styles/home.css --night, the app's dark ground #0D1F22), in sRGB and linear.
// ---------------------------------------------------------------------------------------------------------------
const NIGHT_SRGB = [0x0d / 255, 0x1f / 255, 0x22 / 255] as const;
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const NIGHT = new Vector3(...NIGHT_SRGB.map(toLinear));

// ---------------------------------------------------------------------------------------------------------------
// The shots. Every front render uses one camera and one scale, so the three widths compare honestly side by side.
// Angles in degrees; distances in mm; `shift` moves the frame (a lens shift, so verticals stay vertical), in frames.
// ---------------------------------------------------------------------------------------------------------------
interface Shot {
  /** The turntable: 0 faces the tick ring to the camera; positive turns it to the right. */
  turn: number;
  /** The camera's height above the floor, as an angle. */
  elev: number;
  /** The vertical field of view: a long lens, as for products. */
  fov: number;
  /** The frame's width at the focus plane. */
  frame: number;
  /** Where the camera looks and focuses. */
  target: Vector3;
  shift: Vector2;
  /** The aperture's radius (mm): how shallow the depth of field is. */
  aperture: number;
}

const ro = 32.4; // the band's outer radius (model.ts: R + T)

const model = buildCuff({ finish, size });
const pose = new Group();
pose.rotation.x = Math.PI / 2; // lying on the floor, the face (tick ring, display) toward the camera
pose.position.y = width / 2 + 0.01;
pose.add(model.root);
const turntable = new Group();
turntable.add(pose);

/** A named part's center, on the turntable before it turns. */
function partCenter(name: string): Vector3 {
  turntable.rotation.y = 0;
  turntable.updateMatrixWorld(true);
  const part = model.root.getObjectByName(name);
  if (!part) throw new Error(`no part named ${name}`);
  return new Box3().setFromObject(part).getCenter(new Vector3());
}

/**
 * The display, lit as the stage's setDisplay('time') lights it, then given a photographer's exposure: a lit LED reads
 * far brighter than the metal around it, as it does to the eye, and a dark hole reads as what it is: a fine hole
 * drilled in the metal, darker than the metal around it.
 */
function lightDisplay(gain: number, holes: number) {
  const bits = displayBits('time');
  model.setDisplay(bits, 1);
  const dots = model.root.getObjectByName('display-dots') as InstancedMesh;
  const c = new Color();
  for (let i = 0; i < bits.length; i++) {
    dots.getColorAt(i, c);
    dots.setColorAt(i, c.multiplyScalar(bits[i] ? gain : holes));
  }
  if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
}

/**
 * The sensor lit as the stage's highlight(['sensor']) lights it: the sensor glows in the accent. With `solid` (the
 * default) the band stays solid metal and the rest of the inside stays hidden in it, as a photograph would show it; the
 * stage's see-through glass reads as plastic in a still.
 */
function lightSensor(solid: boolean) {
  model.setGhost(['sensor'], 1);
  const sensor = model.root.getObjectByName('sensor') as Mesh;
  const glass = sensor.material as MeshStandardMaterial;
  glass.emissiveIntensity *= num('sglow', 1.4);
  // The glow comes from the two LEDs under the glass (model.ts: 1.6 mm either side of the middle of a 5.6 mm window),
  // so it is strongest around each and soft across the rest of the window, not a flat fill.
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.fillStyle = `rgb(${Math.round(255 * num('sbase', 0.28))}, ${Math.round(255 * num('sbase', 0.28))}, ${Math.round(255 * num('sbase', 0.28))})`;
  g.fillRect(0, 0, 512, 256);
  g.globalCompositeOperation = 'lighter';
  for (const u of [(2.8 - 1.6) / 5.6, (2.8 + 1.6) / 5.6]) {
    const glow = g.createRadialGradient(u * 512, 128, 0, u * 512, 128, 150);
    glow.addColorStop(0, 'rgb(255, 255, 255)');
    glow.addColorStop(0.35, 'rgb(120, 120, 120)');
    glow.addColorStop(1, 'rgb(0, 0, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 512, 256);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  glass.emissiveMap = map;
  glass.needsUpdate = true;
  // The two green LEDs, exposed as the eye sees them: brighter than the metal.
  sensor.traverse((o) => {
    if (o.name === 'sensor-led') ((o as Mesh).material as MeshBasicMaterial).color.multiplyScalar(num('led', 1.5));
  });
  if (!solid) return;
  const inside = model.root.getObjectByName('inside');
  if (inside) inside.visible = false;
  const shell = new Set(['band', 'band-cap', 'tray', 'lid', 'lid-cap', 'hinge', 'ticks', 'mic-port', 'button']);
  model.root.traverse((o) => {
    if (!shell.has(o.name)) return;
    for (const m of [(o as Mesh).material].flat() as Material[]) {
      m.opacity = 1;
      m.transparent = false;
      m.depthWrite = true;
      m.needsUpdate = true;
    }
  });
}

function shotFor(): Shot {
  if (shot === 'display') {
    // Turn the display's middle to the camera, then a little past, so the band runs off to the left into the soft
    // focus.
    lightDisplay(num('glow', 5), num('holes', 0.1));
    const c = partCenter('display-dots');
    const facing = -Math.atan2(c.x, c.z);
    const turn = (facing * 180) / Math.PI + num('turn', -40);
    const t = c.clone().applyAxisAngle(new Vector3(0, 1, 0), (turn * Math.PI) / 180);
    return { turn, elev: num('elev', 12), fov: 18, frame: num('frame', 30), target: t, shift: new Vector2(num('sx', 0), num('sy', 0.06)), aperture: num('aperture', 1.5) };
  }
  if (shot === 'sensor') {
    // The inside: the face turned away, the camera looking over the near side at the sensor on the far wall.
    lightSensor(num('solid', 1) === 1);
    const c = partCenter('sensor');
    const turn = 180 + num('turn', -25);
    const t = c.clone().applyAxisAngle(new Vector3(0, 1, 0), (turn * Math.PI) / 180);
    return { turn, elev: num('elev', 18), fov: 18, frame: num('frame', 20), target: t, shift: new Vector2(num('sx', 0), num('sy', 0)), aperture: num('aperture', 2.6) };
  }
  // The front: the whole Cuff, the tick ring toward the camera, touching down in the bottom third. The camera aims at
  // the same point for every width, so the three sizes stand on one floor line, side by side in the lineup.
  const c = new Vector3(0, SIZES.pro / 2, ro);
  return { turn: num('turn', 0), elev: num('elev', 34), fov: 18, frame: num('frame', 132), target: c, shift: new Vector2(num('sx', 0), num('sy', 0.19)), aperture: num('aperture', 5) };
}

// ---------------------------------------------------------------------------------------------------------------
// The studio's light, as an environment map
// ---------------------------------------------------------------------------------------------------------------
function softbox(w: number, h: number, at: [number, number, number], color: [number, number, number], power: number): Mesh {
  const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(...color).multiplyScalar(power), side: DoubleSide }));
  m.position.set(...at);
  m.lookAt(0, 0, 0);
  return m;
}

function studioEnvironment(renderer: WebGLRenderer): Texture {
  const env = new Scene();
  const wall = NIGHT.clone().multiplyScalar(num('wall', 2));
  env.add(new Mesh(new SphereGeometry(60, 64, 32), new MeshBasicMaterial({ color: new Color(wall.x, wall.y, wall.z), side: BackSide })));
  const warm: [number, number, number] = [1, 0.93, 0.84]; // about 5000 K: the key's slight warmth
  const neutral: [number, number, number] = [0.96, 0.98, 1];
  // The face of the band stands upright toward the camera, so it mirrors what lies low in front of it: a white bounce
  // card on the table there, out of the frame.
  env.add(softbox(64, 16, [0, -15, 27], [1, 0.97, 0.93], num('card', 1.1)));
  env.add(softbox(30, 20, [-14, 30, 14], warm, num('key', 5)));
  env.add(softbox(56, 4, [0, 34, -8], neutral, num('strip', 16)));
  env.add(softbox(4, 34, [-30, 10, -24], neutral, num('rim', 30)));
  env.add(softbox(4, 34, [28, 10, -26], neutral, num('rim', 30)));
  // Behind and above, at the camera's height: draws a fine line of light along the band's top edge, all the way
  // round, so even the black finish keeps its outline on the night.
  env.add(softbox(64, 8, [0, 20, -32], neutral, num('back', 26)));
  env.add(softbox(40, 10, [0, 9, 40], warm, num('fill', 0.8)));
  const pmrem = new PMREMGenerator(renderer);
  const texture = pmrem.fromScene(env, 0, 0.1, 100, { size: num('env', 1024) }).texture;
  pmrem.dispose();
  return texture;
}

// ---------------------------------------------------------------------------------------------------------------
// The contact shadow: how close the Cuff comes to each point of the floor, seen from below, then blurred
// ---------------------------------------------------------------------------------------------------------------
const SHADOW_RES = 1024;
const SHADOW_HALF = 72; // mm either side of the center

function blur(src: Float32Array, n: number, sigmaPx: number): Float32Array {
  // Three box passes each way: a close Gaussian.
  const w = Math.max(1, Math.round(Math.sqrt((12 * sigmaPx * sigmaPx) / 3 + 1)));
  const r = Math.floor(w / 2);
  let a: Float32Array = src;
  let b: Float32Array = new Float32Array(n * n);
  for (let pass = 0; pass < 3; pass++) {
    for (const horizontal of [true, false]) {
      for (let line = 0; line < n; line++) {
        let sum = 0;
        const at = (k: number) => {
          const kk = Math.min(n - 1, Math.max(0, k));
          return horizontal ? a[line * n + kk]! : a[kk * n + line]!;
        };
        for (let k = -r; k <= r; k++) sum += at(k);
        for (let k = 0; k < n; k++) {
          const idx = horizontal ? line * n + k : k * n + line;
          b[idx] = sum / (2 * r + 1);
          sum += at(k + r + 1) - at(k - r);
        }
      }
      [a, b] = [b, a];
    }
  }
  return a;
}

function contactShadow(renderer: WebGLRenderer, cuff: Object3D): DataTexture {
  const scene = new Scene();
  scene.add(cuff);
  scene.overrideMaterial = new ShaderMaterial({
    side: DoubleSide,
    vertexShader: /* glsl */ `
      varying float vHeight;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        vec4 world = modelMatrix * p;
        vHeight = world.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying float vHeight;
      void main() { gl_FragColor = vec4(vHeight, 0.0, 0.0, 1.0); }`,
  });
  const camera = new OrthographicCamera(-SHADOW_HALF, SHADOW_HALF, SHADOW_HALF, -SHADOW_HALF, 0.01, 300);
  camera.position.set(0, -0.05, 0);
  camera.up.set(0, 0, 1);
  camera.lookAt(0, 1, 0);
  const target = new WebGLRenderTarget(SHADOW_RES, SHADOW_RES, { type: FloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter });
  renderer.setRenderTarget(target);
  renderer.setClearColor(new Color(1000, 0, 0), 1);
  renderer.clear();
  renderer.render(scene, camera);
  const heights = new Float32Array(SHADOW_RES * SHADOW_RES * 4);
  renderer.readRenderTargetPixels(target, 0, 0, SHADOW_RES, SHADOW_RES, heights);
  renderer.setRenderTarget(null);
  target.dispose();
  scene.remove(cuff);

  const n = SHADOW_RES;
  const mmPerPx = (2 * SHADOW_HALF) / n;
  const contact = new Float32Array(n * n);
  const ambient = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const h = heights[i * 4]!;
    if (h > 500) continue;
    contact[i] = Math.exp(-Math.max(0, h) / 0.3);
    ambient[i] = Math.exp(-Math.max(0, h) / 3);
  }
  const c = blur(contact, n, num('contactBlur', 1) / mmPerPx);
  const a = blur(ambient, n, (num('ambientBlur', 0.5) * width + 2) / mmPerPx);
  const kc = num('contact', 1);
  const ka = num('ambient', 1.2);
  const data = new Uint16Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const s = 1 - (1 - Math.min(1, kc * c[i]! * 2)) * (1 - Math.min(1, ka * a[i]! * 1.6));
    data[i * 4] = DataUtils.toHalfFloat(Math.min(0.94, s));
    data[i * 4 + 3] = DataUtils.toHalfFloat(1);
  }
  const texture = new DataTexture(data, n, n, RGBAFormat, HalfFloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// ---------------------------------------------------------------------------------------------------------------
// The passes
// ---------------------------------------------------------------------------------------------------------------
const QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Adds one sample: the floor (night, its light and its shadow) with the tone-mapped, graded Cuff over it. */
function accumulateMaterial(shadow: Texture): ShaderMaterial {
  return new ShaderMaterial({
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tCuff: { value: null },
      tAcc: { value: null },
      tShadow: { value: shadow },
      invProjView: { value: null },
      weight: { value: 1 / SAMPLES },
      night: { value: NIGHT },
      shadowHalf: { value: SHADOW_HALF },
      poolCenter: { value: new Vector2(num('poolX', 0), num('poolZ', -25)) },
      poolRadius: { value: new Vector2(num('poolRX', 50), num('poolRZ', 70)) },
      // Looking into the ring, the camera sits right over the pool; there the floor stays plain night, so the frame
      // still meets its night panel without an edge.
      poolStrength: { value: num('pool', shot === 'sensor' ? 0 : 0.8) },
      exposure: { value: num('exposure', 1) },
      warmth: { value: num('warmth', 0.035) },
      neutral: { value: num('neutral', 1) },
      saturation: { value: num('sat', 0.94) },
    },
    vertexShader: QUAD_VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D tCuff, tAcc, tShadow;
      uniform mat4 invProjView;
      uniform float weight, shadowHalf, poolStrength, exposure, warmth, neutral, saturation;
      uniform vec3 night;
      uniform vec2 poolCenter, poolRadius;
      varying vec2 vUv;

      // three.js's ACES filmic (tonemapping_pars_fragment), the live stage's tone mapping.
      vec3 RRTAndODTFit(vec3 v) {
        vec3 a = v * (v + 0.0245786) - 0.000090537;
        vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
        return a / b;
      }
      vec3 aces(vec3 color) {
        const mat3 inM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
        const mat3 outM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
        color *= exposure / 0.6;
        color = outM * RRTAndODTFit(inM * color);
        return clamp(color, 0.0, 1.0);
      }
      // Khronos PBR Neutral (three.js NeutralToneMapping): made for products, it keeps a material's own color
      // (the gold stays gold) and has a gentle toe, so the black finish keeps its form.
      vec3 neutralMap(vec3 color) {
        const float start = 0.8 - 0.04;
        const float desaturation = 0.15;
        color *= exposure;
        float x = min(color.r, min(color.g, color.b));
        float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
        color -= offset;
        float peak = max(color.r, max(color.g, color.b));
        if (peak < start) return color;
        float d = 1.0 - start;
        float newPeak = 1.0 - d * d / (peak + d - start);
        color *= newPeak / peak;
        float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
        return mix(color, vec3(newPeak), g);
      }
      vec3 toneMap(vec3 c) { return neutral > 0.5 ? neutralMap(c) : aces(c); }
      // The grade: a touch of warmth in the light, and the darkest metal kept in the night's green, not grey.
      vec3 grade(vec3 c) {
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, saturation);
        c *= mix(vec3(1.0), vec3(1.0 + warmth, 1.0, 1.0 - warmth), smoothstep(0.25, 0.9, l));
        float dark = 1.0 - smoothstep(0.0, 0.02, l);
        return mix(c, max(c, night * 0.55), dark);
      }
      vec3 floorAt(vec2 ndc) {
        vec4 a = invProjView * vec4(ndc, -1.0, 1.0); a /= a.w;
        vec4 b = invProjView * vec4(ndc, 1.0, 1.0); b /= b.w;
        vec3 d = b.xyz - a.xyz;
        if (d.y >= 0.0) return night;
        vec3 p = a.xyz + d * (-a.y / d.y);
        vec2 k = (p.xz - poolCenter) / poolRadius;
        float pool = exp(-dot(k, k) * 2.0);
        vec2 suv = (p.xz + shadowHalf) / (2.0 * shadowHalf);
        float s = (suv.x > 0.0 && suv.x < 1.0 && suv.y > 0.0 && suv.y < 1.0) ? texture2D(tShadow, suv).r : 0.0;
        return night * (1.0 + poolStrength * pool) * (1.0 - s);
      }
      void main() {
        vec3 color = floorAt(vUv * 2.0 - 1.0);
        vec4 cuff = texture2D(tCuff, vUv);
        if (cuff.a > 0.0001) {
          vec3 metal = grade(toneMap(cuff.rgb / cuff.a));
          color = color * (1.0 - cuff.a) + metal * min(cuff.a, 1.0);
        }
        gl_FragColor = texture2D(tAcc, vUv) + vec4(color * weight, weight);
      }`,
  });
}

/** The finished frame: linear to sRGB, with a half-step dither where the light changes (never on the flat night). */
function outputMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    uniforms: { tAcc: { value: null }, nightSrgb: { value: new Vector3(...NIGHT_SRGB) } },
    vertexShader: QUAD_VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D tAcc;
      uniform vec3 nightSrgb;
      varying vec2 vUv;
      vec3 oetf(vec3 c) {
        c = max(c, 0.0);
        return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
      }
      // A 4 x 4 ordered dither, from 0 to 1: a regular pattern the PNG's filters predict, so the file stays small.
      float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
      float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
      void main() {
        vec4 acc = texture2D(tAcc, vUv);
        vec3 s = oetf(acc.rgb / max(acc.a, 1e-6));
        vec3 off = abs(s - nightSrgb) * 255.0;
        if (max(off.r, max(off.g, off.b)) > 0.6) s += (bayer4(gl_FragCoord.xy) - 0.47) / 255.0;
        gl_FragColor = vec4(s, 1.0);
      }`,
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The lens: thin-lens samples on a Vogel disc, each with a sub-pixel jitter (Halton 2, 3)
// ---------------------------------------------------------------------------------------------------------------
const halton = (i: number, b: number) => {
  let f = 1;
  let r = 0;
  for (let k = i; k > 0; k = Math.floor(k / b)) {
    f /= b;
    r += f * (k % b);
  }
  return r;
};

async function main() {
  const renderer = new WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  document.body.append(renderer.domElement);
  const W = renderer.domElement.width;
  const H = renderer.domElement.height;
  if (!renderer.extensions.has('EXT_color_buffer_float')) throw new Error('no float render targets');

  const clock = performance.now();
  const lap = (what: string) => console.log(`${what}: ${((performance.now() - clock) / 1000).toFixed(1)} s`);
  const s = shotFor();
  turntable.rotation.y = (s.turn * Math.PI) / 180;
  turntable.updateMatrixWorld(true);

  const cuffScene = new Scene();
  cuffScene.environment = studioEnvironment(renderer);
  lap('environment');
  const shadow = contactShadow(renderer, turntable);
  lap('contact shadow');
  cuffScene.add(turntable);

  // The camera: on +Z, `elev` above the floor, looking at the target.
  const aspect = W / H;
  const halfH = s.frame / aspect / 2;
  const distance = halfH / Math.tan(((s.fov / 2) * Math.PI) / 180);
  const e = (s.elev * Math.PI) / 180;
  const eye = s.target.clone().add(new Vector3(0, Math.sin(e), Math.cos(e)).multiplyScalar(distance));
  const base = new PerspectiveCamera(s.fov, aspect, 1, distance * 4);
  base.position.copy(eye);
  base.lookAt(s.target);
  base.updateMatrixWorld(true);
  const right = new Vector3().setFromMatrixColumn(base.matrixWorld, 0);
  const up = new Vector3().setFromMatrixColumn(base.matrixWorld, 1);
  const halfW = halfH * aspect;
  const near = 1;
  const far = distance * 4;

  const rtOptions = { type: HalfFloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: true } as const;
  const cuffTarget = new WebGLRenderTarget(W, H, rtOptions);
  let accA = new WebGLRenderTarget(W, H, { ...rtOptions, type: FloatType, depthBuffer: false });
  let accB = new WebGLRenderTarget(W, H, { ...rtOptions, type: FloatType, depthBuffer: false });
  for (const t of [accA, accB]) {
    renderer.setRenderTarget(t);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
  }

  const quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const quadScene = new Scene();
  quadScene.add(quad);
  const accumulate = accumulateMaterial(shadow);
  const output = outputMaterial();

  const camera = new PerspectiveCamera(s.fov, aspect, near, far);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const shiftX = s.shift.x * 2 * halfW;
  const shiftY = s.shift.y * 2 * halfH;
  const pxW = (2 * halfW) / W;
  const pxH = (2 * halfH) / H;
  for (let i = 0; i < SAMPLES; i++) {
    const radius = SAMPLES > 1 ? s.aperture * Math.sqrt((i + 0.5) / SAMPLES) : 0;
    const ax = radius * Math.cos(i * golden);
    const ay = radius * Math.sin(i * golden);
    const jx = SAMPLES > 1 ? halton(i + 1, 2) - 0.5 : 0;
    const jy = SAMPLES > 1 ? halton(i + 1, 3) - 0.5 : 0;
    camera.position.copy(eye).addScaledVector(right, ax).addScaledVector(up, ay);
    camera.quaternion.copy(base.quaternion);
    camera.updateMatrixWorld(true);
    // The frame on the focus plane, seen from this point of the aperture.
    const k = near / distance;
    const l = (-halfW + shiftX - ax + jx * pxW) * k;
    const r = (halfW + shiftX - ax + jx * pxW) * k;
    const t = (halfH + shiftY - ay + jy * pxH) * k;
    const b = (-halfH + shiftY - ay + jy * pxH) * k;
    camera.projectionMatrix.makePerspective(l, r, t, b, near, far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    renderer.setRenderTarget(cuffTarget);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(cuffScene, camera);

    quad.material = accumulate;
    accumulate.uniforms.tCuff!.value = cuffTarget.texture;
    accumulate.uniforms.tAcc!.value = accA.texture;
    accumulate.uniforms.invProjView!.value = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).invert();
    renderer.setRenderTarget(accB);
    renderer.render(quadScene, quadCamera);
    [accA, accB] = [accB, accA];
    if (i === 0) lap('first sample');
    if (i % 8 === 7) await new Promise((done) => setTimeout(done, 0));
  }
  lap(`${SAMPLES} samples`);

  quad.material = output;
  output.uniforms.tAcc!.value = accA.texture;
  renderer.setRenderTarget(null);
  renderer.render(quadScene, quadCamera);
  (window as unknown as { __png: string }).__png = renderer.domElement.toDataURL('image/png');
  lap('encoded');
}

main().then(
  () => (document.title = 'studio-ready'),
  (error: unknown) => (document.title = `studio-failed: ${error instanceof Error ? error.message : String(error)}`),
);
