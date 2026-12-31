import { PERIODS, type PeriodDef, type PeriodId } from './time';

export type KeyTheme = 'light' | 'dark';

interface AmbientGlow {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
}

interface CelestialBody {
  kind: 'sun' | 'moon';
  x: number;
  y: number;
  /** 半径，相对视口短边 */
  r: number;
  color: string;
  edge: string;
  halo: string;
  haloAlpha: number;
  crater?: boolean;
}

interface CloudConfig {
  color: string;
  alpha: number;
  count: number;
  yMin: number;
  yMax: number;
  scaleMin: number;
  scaleMax: number;
  /** 每秒横向漂移（视口宽度的比例） */
  drift: number;
  squash: number;
}

interface HillConfig {
  /** 山脊基准高度（视口高度比例） */
  base: number;
  amp: number;
  freq: number;
  phase: number;
  color: string;
}

interface HazeConfig {
  color: string;
  alpha: number;
  y: number;
  height: number;
}

interface WaterConfig {
  top: number;
  topColor: string;
  bottomColor: string;
  glowColor: string;
  glowX: number;
  lines: number;
}

export type ParticleKind = 'petals' | 'seeds' | 'fireflies' | 'motes' | 'none';

export interface SceneDef extends PeriodDef {
  keyTheme: KeyTheme;
  accent: string;
  accentInk: string;
  accentRgb: [number, number, number];
  sky: [string, string, string];
  ambient: AmbientGlow[];
  body: CelestialBody;
  /** 星星密度 0..1 */
  stars: number;
  milkyWay: number;
  cloud: CloudConfig;
  hills: HillConfig[];
  haze: HazeConfig;
  variant: PeriodId;
  birds: number;
  particles: ParticleKind;
  water?: WaterConfig;
  seed: number;
}

type Rgb = [number, number, number];
const TAU = Math.PI * 2;
const rgbCache = new Map<string, Rgb>();

function hexToRgb(hex: string): Rgb {
  const cached = rgbCache.get(hex);
  if (cached) return cached;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const value = Number.parseInt(h, 16);
  const rgb: Rgb = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  rgbCache.set(hex, rgb);
  return rgb;
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(4)})`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 稳定的伪随机，保证每次刷新同一时段的星空、云和飞鸟位置一致 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PERIOD_BY_ID = new Map(PERIODS.map((p) => [p.id, p]));

function defineScene(
  id: PeriodId,
  def: Omit<SceneDef, 'id' | 'name' | 'phrase' | 'start' | 'end'>,
): SceneDef {
  const period = PERIOD_BY_ID.get(id);
  if (!period) throw new Error(`Missing period definition: ${id}`);
  return { ...period, ...def };
}

/* ------------------------------------------------------------------ */
/* 六套时段场景                                                         */
/* ------------------------------------------------------------------ */

const SCENES: Record<PeriodId, SceneDef> = {
  lateNight: defineScene('lateNight', {
    keyTheme: 'dark',
    accent: '#a9beff',
    accentInk: '#0e1737',
    accentRgb: hexToRgb('#a9beff'),
    sky: ['#060b20', '#0e1938', '#243463'],
    ambient: [
      { x: 0.79, y: 0.23, r: 0.5, color: '#7d95ff', alpha: 0.17 },
      { x: 0.18, y: 0.86, r: 0.55, color: '#3c6fc8', alpha: 0.15 },
    ],
    body: {
      kind: 'moon',
      x: 0.8,
      y: 0.205,
      r: 0.035,
      color: '#f4f7ff',
      edge: '#bfd2ff',
      halo: '#93b1ff',
      haloAlpha: 0.36,
    },
    stars: 1,
    milkyWay: 0.85,
    cloud: {
      color: '#92a9ea',
      alpha: 0.1,
      count: 3,
      yMin: 0.37,
      yMax: 0.52,
      scaleMin: 0.7,
      scaleMax: 1.1,
      drift: 0.0022,
      squash: 0.55,
    },
    hills: [
      { base: 0.625, amp: 0.034, freq: 0.72, phase: 1.2, color: '#1c2b55' },
      { base: 0.695, amp: 0.044, freq: 0.94, phase: 4.1, color: '#142145' },
      { base: 0.795, amp: 0.045, freq: 0.6, phase: 2.3, color: '#0b1430' },
    ],
    haze: { color: '#8ba4ea', alpha: 0.13, y: 0.61, height: 0.14 },
    variant: 'lateNight',
    birds: 0,
    particles: 'motes',
    seed: 11,
  }),

  dawn: defineScene('dawn', {
    keyTheme: 'light',
    accent: '#c8604b',
    accentInk: '#fffaf4',
    accentRgb: hexToRgb('#c8604b'),
    sky: ['#7ea6d3', '#e7c2c7', '#ffe1c4'],
    ambient: [
      { x: 0.69, y: 0.575, r: 0.52, color: '#ffe0a3', alpha: 0.52 },
      { x: 0.14, y: 0.28, r: 0.5, color: '#b6d3f1', alpha: 0.24 },
    ],
    body: {
      kind: 'sun',
      x: 0.69,
      y: 0.585,
      r: 0.05,
      color: '#fff3cc',
      edge: '#ffbf7e',
      halo: '#ffd698',
      haloAlpha: 0.64,
    },
    stars: 0.07,
    milkyWay: 0,
    cloud: {
      color: '#fff1e8',
      alpha: 0.5,
      count: 4,
      yMin: 0.27,
      yMax: 0.46,
      scaleMin: 0.8,
      scaleMax: 1.3,
      drift: 0.0036,
      squash: 0.62,
    },
    hills: [
      { base: 0.632, amp: 0.03, freq: 0.78, phase: 2.2, color: '#a7b5d8' },
      { base: 0.7, amp: 0.04, freq: 1.04, phase: 0.9, color: '#889bc7' },
      { base: 0.8, amp: 0.046, freq: 0.7, phase: 3.6, color: '#6b81b2' },
    ],
    haze: { color: '#ffe8d4', alpha: 0.4, y: 0.605, height: 0.14 },
    variant: 'dawn',
    birds: 4,
    particles: 'petals',
    seed: 23,
  }),

  morning: defineScene('morning', {
    keyTheme: 'light',
    accent: '#1f8a87',
    accentInk: '#f8fffd',
    accentRgb: hexToRgb('#1f8a87'),
    sky: ['#5eb1e5', '#a8dcf2', '#e9f7ee'],
    ambient: [
      { x: 0.21, y: 0.23, r: 0.48, color: '#fff6c8', alpha: 0.46 },
      { x: 0.8, y: 0.8, r: 0.58, color: '#c1f1e2', alpha: 0.24 },
    ],
    body: {
      kind: 'sun',
      x: 0.21,
      y: 0.23,
      r: 0.04,
      color: '#fff9dd',
      edge: '#ffe999',
      halo: '#fff3ba',
      haloAlpha: 0.5,
    },
    stars: 0,
    milkyWay: 0,
    cloud: {
      color: '#ffffff',
      alpha: 0.82,
      count: 5,
      yMin: 0.21,
      yMax: 0.46,
      scaleMin: 0.82,
      scaleMax: 1.45,
      drift: 0.0052,
      squash: 0.7,
    },
    hills: [
      { base: 0.652, amp: 0.034, freq: 0.7, phase: 0.4, color: '#b4ddd6' },
      { base: 0.728, amp: 0.044, freq: 0.95, phase: 2.8, color: '#83c9be' },
      { base: 0.832, amp: 0.04, freq: 0.62, phase: 5.1, color: '#56a99e' },
    ],
    haze: { color: '#eafbf5', alpha: 0.3, y: 0.62, height: 0.13 },
    variant: 'morning',
    birds: 6,
    particles: 'seeds',
    seed: 37,
  }),

  afternoon: defineScene('afternoon', {
    keyTheme: 'light',
    accent: '#b1731e',
    accentInk: '#fffdf6',
    accentRgb: hexToRgb('#b1731e'),
    sky: ['#68b0d8', '#b8dfea', '#f8edd2'],
    ambient: [
      { x: 0.8, y: 0.25, r: 0.54, color: '#fff0be', alpha: 0.55 },
      { x: 0.18, y: 0.86, r: 0.55, color: '#e9e3b2', alpha: 0.27 },
    ],
    body: {
      kind: 'sun',
      x: 0.795,
      y: 0.25,
      r: 0.045,
      color: '#fffbe8',
      edge: '#ffdc91',
      halo: '#ffe9aa',
      haloAlpha: 0.58,
    },
    stars: 0,
    milkyWay: 0,
    cloud: {
      color: '#fff9ec',
      alpha: 0.68,
      count: 4,
      yMin: 0.29,
      yMax: 0.47,
      scaleMin: 0.75,
      scaleMax: 1.25,
      drift: 0.0038,
      squash: 0.6,
    },
    hills: [
      { base: 0.642, amp: 0.032, freq: 0.75, phase: 1.5, color: '#c7dda7' },
      { base: 0.716, amp: 0.042, freq: 0.98, phase: 3.4, color: '#9ec387' },
      { base: 0.82, amp: 0.048, freq: 0.66, phase: 0.2, color: '#77a46d' },
      { base: 0.94, amp: 0.024, freq: 1.2, phase: 2.5, color: '#5b8860' },
    ],
    haze: { color: '#fbf0cf', alpha: 0.3, y: 0.61, height: 0.13 },
    variant: 'afternoon',
    birds: 3,
    particles: 'seeds',
    seed: 41,
  }),

  dusk: defineScene('dusk', {
    keyTheme: 'dark',
    accent: '#ffb06c',
    accentInk: '#3a1b17',
    accentRgb: hexToRgb('#ffb06c'),
    sky: ['#394784', '#c97492', '#ffc27a'],
    ambient: [
      { x: 0.5, y: 0.585, r: 0.58, color: '#ffd38f', alpha: 0.58 },
      { x: 0.17, y: 0.2, r: 0.48, color: '#ff9a8c', alpha: 0.16 },
    ],
    body: {
      kind: 'sun',
      x: 0.5,
      y: 0.585,
      r: 0.074,
      color: '#fff0c5',
      edge: '#ff9d60',
      halo: '#ffbe7b',
      haloAlpha: 0.72,
    },
    stars: 0.17,
    milkyWay: 0,
    cloud: {
      color: '#ffd4ba',
      alpha: 0.42,
      count: 5,
      yMin: 0.17,
      yMax: 0.44,
      scaleMin: 0.9,
      scaleMax: 1.55,
      drift: 0.0028,
      squash: 0.36,
    },
    hills: [
      { base: 0.6, amp: 0.034, freq: 0.8, phase: 2.0, color: '#8f5f88' },
      { base: 0.665, amp: 0.04, freq: 1.0, phase: 4.4, color: '#5c4278' },
      { base: 0.87, amp: 0.032, freq: 0.55, phase: 1.1, color: '#23264f' },
    ],
    haze: { color: '#ffcf9a', alpha: 0.36, y: 0.585, height: 0.11 },
    variant: 'dusk',
    birds: 5,
    particles: 'motes',
    water: {
      top: 0.695,
      topColor: '#f0a087',
      bottomColor: '#2b2c5b',
      glowColor: '#ffd08a',
      glowX: 0.5,
      lines: 42,
    },
    seed: 53,
  }),

  evening: defineScene('evening', {
    keyTheme: 'dark',
    accent: '#f0c778',
    accentInk: '#2a2148',
    accentRgb: hexToRgb('#f0c778'),
    sky: ['#101843', '#2e3a82', '#7b68ad'],
    ambient: [
      { x: 0.24, y: 0.23, r: 0.48, color: '#9ab0ff', alpha: 0.17 },
      { x: 0.8, y: 0.84, r: 0.58, color: '#ffb68a', alpha: 0.15 },
    ],
    body: {
      kind: 'moon',
      x: 0.235,
      y: 0.235,
      r: 0.048,
      color: '#fff6dd',
      edge: '#f4d18a',
      halo: '#ffe4a8',
      haloAlpha: 0.48,
      crater: true,
    },
    stars: 0.72,
    milkyWay: 0.38,
    cloud: {
      color: '#c7b3e8',
      alpha: 0.16,
      count: 3,
      yMin: 0.41,
      yMax: 0.55,
      scaleMin: 0.8,
      scaleMax: 1.2,
      drift: 0.0024,
      squash: 0.5,
    },
    hills: [
      { base: 0.64, amp: 0.034, freq: 0.78, phase: 2.6, color: '#3a3c7a' },
      { base: 0.715, amp: 0.044, freq: 0.98, phase: 5.0, color: '#282c65' },
      { base: 0.82, amp: 0.04, freq: 0.62, phase: 1.4, color: '#181e4b' },
    ],
    haze: { color: '#b9a2dd', alpha: 0.22, y: 0.625, height: 0.12 },
    variant: 'evening',
    birds: 0,
    particles: 'fireflies',
    seed: 67,
  }),
};

export const ALL_SCENES: SceneDef[] = PERIODS.map((p) => SCENES[p.id]);

export function getSceneForPeriod(id: PeriodId): SceneDef {
  return SCENES[id];
}

export function getSceneForMinutes(minutesOfDay: number): SceneDef {
  const hour = (((minutesOfDay % 1440) + 1440) % 1440) / 60;
  return ALL_SCENES.find((s) => hour >= s.start && hour < s.end) ?? ALL_SCENES[0];
}

/* ------------------------------------------------------------------ */
/* 预生成的布局缓存                                                     */
/* ------------------------------------------------------------------ */

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  base: number;
  bright: boolean;
}

interface CloudInst {
  x: number;
  y: number;
  scale: number;
  depth: number;
  speedFactor: number;
}

interface Shimmer {
  x: number;
  y: number;
  len: number;
  thick: number;
  phase: number;
  speed: number;
  alpha: number;
  warm: boolean;
}

interface Particle {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  drift: number;
}

interface BirdInst {
  baseX: number;
  y: number;
  speed: number;
  dir: number;
  phase: number;
  size: number;
  depth: number;
}

const starCache = new Map<PeriodId, Star[]>();
const cloudLayoutCache = new Map<PeriodId, CloudInst[]>();
const cloudSpriteCache = new Map<string, HTMLCanvasElement>();
const shimmerCache = new Map<PeriodId, Shimmer[]>();
const particleCache = new Map<PeriodId, Particle[]>();
const birdCache = new Map<PeriodId, BirdInst[]>();

function getStars(scene: SceneDef): Star[] {
  const cached = starCache.get(scene.id);
  if (cached) return cached;
  const rng = mulberry32(scene.seed * 101 + 7);
  const count = Math.round(215 * scene.stars);
  const list: Star[] = [];
  for (let i = 0; i < count; i++) {
    list.push({
      x: rng(),
      y: Math.pow(rng(), 1.28) * 0.6,
      r: 0.5 + rng() * 1.25,
      phase: rng() * TAU,
      speed: 0.4 + rng() * 1.5,
      base: 0.32 + rng() * 0.62,
      bright: rng() > 0.89,
    });
  }
  starCache.set(scene.id, list);
  return list;
}

function getCloudLayout(scene: SceneDef): CloudInst[] {
  const cached = cloudLayoutCache.get(scene.id);
  if (cached) return cached;
  const rng = mulberry32(scene.seed * 37 + 11);
  const list: CloudInst[] = [];
  for (let i = 0; i < scene.cloud.count; i++) {
    const depth = rng();
    list.push({
      x: (i / scene.cloud.count + rng() * 0.22) % 1,
      y: lerp(scene.cloud.yMin, scene.cloud.yMax, rng()),
      scale: lerp(scene.cloud.scaleMin, scene.cloud.scaleMax, rng()),
      depth,
      speedFactor: 0.55 + depth * 0.75,
    });
  }
  cloudLayoutCache.set(scene.id, list);
  return list;
}

function getCloudSprite(color: string): HTMLCanvasElement {
  const cached = cloudSpriteCache.get(color);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // 多团柔边云絮叠在一起，边缘虚化、中心厚实
    const puffs: Array<[number, number, number, number]> = [
      [66, 108, 46, 0.68],
      [112, 90, 58, 0.92],
      [158, 100, 52, 0.84],
      [206, 84, 46, 0.8],
      [254, 102, 42, 0.7],
      [292, 112, 34, 0.52],
      [160, 118, 60, 0.6],
      [96, 120, 44, 0.58],
    ];
    for (const [cx, cy, r, a] of puffs) {
      const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      g.addColorStop(0, rgba(color, a));
      g.addColorStop(0.5, rgba(color, a * 0.66));
      g.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
    }
  }
  cloudSpriteCache.set(color, canvas);
  return canvas;
}

function getShimmers(scene: SceneDef): Shimmer[] {
  const cached = shimmerCache.get(scene.id);
  if (cached) return cached;
  const rng = mulberry32(scene.seed * 211 + 5);
  const count = scene.water?.lines ?? 0;
  const list: Shimmer[] = [];
  for (let i = 0; i < count; i++) {
    const nearCenter = i < count * 0.6;
    const spread = nearCenter ? 0.2 : 0.4;
    const x = (scene.water?.glowX ?? 0.5) + (rng() + rng() - 1) * spread;
    list.push({
      x: clamp(x, 0.04, 0.96),
      y: Math.pow(rng(), 1.15),
      len: nearCenter ? 0.018 + rng() * 0.075 : 0.012 + rng() * 0.04,
      thick: 0.9 + rng() * 1.7,
      phase: rng() * TAU,
      speed: 0.4 + rng() * 0.9,
      alpha: (nearCenter ? 0.26 : 0.13) + rng() * 0.2,
      warm: rng() > 0.32,
    });
  }
  shimmerCache.set(scene.id, list);
  return list;
}

function getParticles(scene: SceneDef): Particle[] {
  const cached = particleCache.get(scene.id);
  if (cached) return cached;
  const count =
    scene.particles === 'fireflies' ? 26 : scene.particles === 'seeds' ? 22 : scene.particles === 'petals' ? 16 : 20;
  const rng = mulberry32(scene.seed * 313 + 17);
  const list: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const firefly = scene.particles === 'fireflies';
    list.push({
      x: rng(),
      y: firefly ? 0.52 + rng() * 0.42 : 0.08 + rng() * 0.78,
      r: firefly ? 1.1 + rng() * 1.1 : 1 + rng() * 1.6,
      phase: rng() * TAU,
      speed: 0.25 + rng() * 0.55,
      drift: 0.6 + rng() * 0.9,
    });
  }
  particleCache.set(scene.id, list);
  return list;
}

function getBirds(scene: SceneDef): BirdInst[] {
  const cached = birdCache.get(scene.id);
  if (cached) return cached;
  const rng = mulberry32(scene.seed * 61 + 9);
  const list: BirdInst[] = [];
  for (let i = 0; i < scene.birds; i++) {
    list.push({
      baseX: rng(),
      y: 0.14 + rng() * 0.26,
      speed: 0.007 + rng() * 0.006,
      dir: rng() > 0.3 ? 1 : -1,
      phase: rng() * TAU,
      size: 5.5 + rng() * 6.5,
      depth: rng(),
    });
  }
  birdCache.set(scene.id, list);
  return list;
}

/* ------------------------------------------------------------------ */
/* 绘制原语                                                             */
/* ------------------------------------------------------------------ */

function softEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number,
): void {
  if (rx <= 0 || ry <= 0 || alpha <= 0) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.55, rgba(color, alpha * 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawMilkyWay(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef): void {
  if (scene.milkyWay <= 0) return;
  const span = Math.max(W, H) * 0.72;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(W * 0.55, H * 0.2);
  ctx.rotate(-0.48);
  ctx.scale(1, 0.23);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, span);
  g.addColorStop(0, rgba('#a9bcff', 0.16 * scene.milkyWay));
  g.addColorStop(0.45, rgba('#8b8cf0', 0.075 * scene.milkyWay));
  g.addColorStop(1, rgba('#8b8cf0', 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, span, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawStars(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef, t: number): void {
  if (scene.stars <= 0) return;
  const stars = getStars(scene);
  const scale = 0.82 + Math.min(W, H) / 1600;
  ctx.save();
  for (const star of stars) {
    const twinkle = 0.58 + 0.42 * Math.sin(t * star.speed + star.phase);
    const alpha = clamp(star.base * twinkle, 0, 1);
    const x = star.x * W;
    const y = star.y * H;
    const r = star.r * scale;
    ctx.fillStyle = `rgba(236,242,255,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    if (star.bright) {
      const len = r * 4.2;
      ctx.strokeStyle = `rgba(226,236,255,${(alpha * 0.45).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(x - len, y);
      ctx.lineTo(x + len, y);
      ctx.moveTo(x, y - len);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    }
  }
  ctx.restore();
}

const CONSTELLATIONS: Array<Array<[number, number]>> = [
  [
    [0.075, 0.14],
    [0.12, 0.2],
    [0.172, 0.17],
    [0.205, 0.245],
    [0.158, 0.28],
    [0.11, 0.25],
  ],
  [
    [0.385, 0.095],
    [0.432, 0.15],
    [0.49, 0.125],
    [0.52, 0.19],
    [0.47, 0.225],
  ],
  [
    [0.6, 0.3],
    [0.652, 0.26],
    [0.703, 0.298],
    [0.74, 0.245],
  ],
];

function drawConstellations(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef): void {
  if (scene.stars < 0.55) return;
  ctx.save();
  const strength = scene.variant === 'lateNight' ? 0.17 : 0.1;
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = `rgba(200,216,255,${strength})`;
  for (const group of CONSTELLATIONS) {
    ctx.beginPath();
    group.forEach(([x, y], i) => {
      const px = x * W;
      const py = y * H;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(240,246,255,.78)';
  for (const group of CONSTELLATIONS) {
    for (const [x, y] of group) {
      ctx.beginPath();
      ctx.arc(x * W, y * H, 1.25, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawAurora(ctx: CanvasRenderingContext2D, W: number, H: number, t: number): void {
  const ribbons = [
    { y: 0.1, amp: 0.03, freq: 1.0, phase: 0.3, color: '#6fe3d2', alpha: 0.085, width: 0.032, len: 0.72, speed: 0.03 },
    { y: 0.15, amp: 0.036, freq: 0.82, phase: 2.2, color: '#7fa8ff', alpha: 0.075, width: 0.028, len: 0.64, speed: 0.024 },
    { y: 0.07, amp: 0.024, freq: 1.4, phase: 4.3, color: '#8be7e0', alpha: 0.05, width: 0.02, len: 0.52, speed: 0.04 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const step = Math.max(14, W / 68);
  for (const ribbon of ribbons) {
    const length = W * ribbon.len;
    const grad = ctx.createLinearGradient(0, 0, length, 0);
    grad.addColorStop(0, rgba(ribbon.color, 0));
    grad.addColorStop(0.22, rgba(ribbon.color, ribbon.alpha));
    grad.addColorStop(0.7, rgba(ribbon.color, ribbon.alpha * 0.82));
    grad.addColorStop(1, rgba(ribbon.color, 0));
    ctx.strokeStyle = grad;
    const passes: Array<[number, number]> = [
      [3.4, 0.24],
      [1.55, 0.46],
      [0.48, 1],
    ];
    for (const [widthMul, alphaMul] of passes) {
      ctx.globalAlpha = alphaMul;
      ctx.lineWidth = Math.max(3, H * ribbon.width * widthMul);
      ctx.beginPath();
      for (let x = -10; x <= length + 10; x += step) {
        const u = clamp(x / length, 0, 1);
        const env = Math.sin(Math.PI * u);
        const y =
          H *
          (ribbon.y +
            ribbon.amp * Math.sin(u * ribbon.freq * TAU + ribbon.phase + t * ribbon.speed) * env +
            0.009 * Math.sin(u * 9 + ribbon.phase * 2 + t * 0.07) * env);
        if (x <= -10) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawShootingStars(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, scene: SceneDef): void {
  if (scene.variant !== 'lateNight' && scene.variant !== 'evening') return;
  const period = scene.variant === 'lateNight' ? 7.4 : 11.5;
  const cycle = Math.floor(t / period);
  const local = t - cycle * period;
  const duration = 1.2;
  if (local > duration) return;
  const rng = mulberry32(scene.seed * 977 + cycle * 131);
  const startX = W * (0.12 + rng() * 0.62);
  const startY = H * (0.06 + rng() * 0.2);
  const dx = W * 0.085;
  const dy = H * 0.08;
  const p = local / duration;
  const alpha = Math.sin(Math.PI * p) * (scene.variant === 'lateNight' ? 0.85 : 0.6);
  const hx = startX + dx * p;
  const hy = startY + dy * p;
  const tx = hx - dx * 0.24;
  const ty = hy - dy * 0.24;
  const g = ctx.createLinearGradient(tx, ty, hx, hy);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, `rgba(255,255,255,${alpha.toFixed(3)})`);
  ctx.save();
  ctx.strokeStyle = g;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(hx, hy, 1.7, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawCelestial(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef, t: number): void {
  const { body } = scene;
  const unit = Math.min(W, H);
  const cx = body.x * W;
  const cy = body.y * H;
  const r = body.r * unit;
  const breathe = 1 + 0.025 * Math.sin(t * 0.32 + scene.seed);

  // 外层大光晕
  const haloRadius = r * 7.6 * breathe;
  const halo = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, haloRadius);
  halo.addColorStop(0, rgba(body.halo, body.haloAlpha));
  halo.addColorStop(0.32, rgba(body.halo, body.haloAlpha * 0.42));
  halo.addColorStop(0.68, rgba(body.halo, body.haloAlpha * 0.12));
  halo.addColorStop(1, rgba(body.halo, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, haloRadius, 0, TAU);
  ctx.fill();

  // 星体圆盘
  const disk = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.3, r * 0.08, cx, cy, r * 1.05);
  disk.addColorStop(0, '#ffffff');
  disk.addColorStop(0.32, body.color);
  disk.addColorStop(0.82, body.color);
  disk.addColorStop(1, body.edge);
  ctx.fillStyle = disk;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();

  if (body.kind === 'moon') {
    // 月面纹理：几枚很淡的环形山，只做氛围，不抢主体
    const rng = mulberry32(scene.seed * 73 + 1);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.98, 0, TAU);
    ctx.clip();
    const count = scene.variant === 'evening' ? 5 : 4;
    for (let i = 0; i < count; i++) {
      const angle = rng() * TAU;
      const dist = rng() * r * 0.62;
      const craterR = r * (0.1 + rng() * 0.17);
      const mx = cx + Math.cos(angle) * dist;
      const my = cy + Math.sin(angle) * dist;
      ctx.fillStyle = rgba(body.edge, 0.2);
      ctx.beginPath();
      ctx.arc(mx, my, craterR, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba(body.edge, 0.26);
      ctx.lineWidth = Math.max(1, r * 0.018);
      ctx.beginPath();
      ctx.arc(mx, my, craterR, Math.PI * 0.9, Math.PI * 1.8);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    // 太阳核心再叠一层柔亮
    softEllipse(ctx, cx, cy, r * 1.9, r * 1.9, body.color, 0.36 + 0.05 * Math.sin(t * 0.5));
  }
}

function drawClouds(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef, t: number): void {
  const cfg = scene.cloud;
  if (cfg.alpha <= 0 || cfg.count <= 0) return;
  const sprite = getCloudSprite(cfg.color);
  const layout = getCloudLayout(scene);
  const baseW = clamp(W * 0.26, 175, 430);
  for (const cloud of layout) {
    const travel = (((cloud.x + t * cfg.drift * cloud.speedFactor) % 1.3) + 1.3) % 1.3;
    const x = (travel - 0.15) * W;
    const y = cloud.y * H + Math.sin(t * 0.06 + cloud.depth * 8) * H * 0.006;
    const w = baseW * cloud.scale;
    const h = w * (160 / 360) * cfg.squash;
    ctx.save();
    ctx.globalAlpha = clamp(cfg.alpha * (0.58 + cloud.depth * 0.42), 0, 1);
    ctx.drawImage(sprite, x - w / 2, y - h / 2, w, h);
    ctx.restore();
  }
}

function drawLightShafts(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef, t: number): void {
  const { body } = scene;
  const sx = body.x * W;
  const sy = body.y * H;
  const len = Math.hypot(W, H) * 1.08;
  const shafts = [
    { angle: 2.48, width: 0.085, alpha: 0.075 },
    { angle: 2.62, width: 0.05, alpha: 0.055 },
    { angle: 2.33, width: 0.035, alpha: 0.048 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const shaft of shafts) {
    const sway = Math.sin(t * 0.07 + shaft.angle * 4) * 0.012;
    const spread = shaft.width + sway;
    const a1 = shaft.angle - spread;
    const a2 = shaft.angle + spread;
    const x1 = sx + Math.cos(a1) * len;
    const y1 = sy + Math.sin(a1) * len;
    const x2 = sx + Math.cos(a2) * len;
    const y2 = sy + Math.sin(a2) * len;
    const ex = (x1 + x2) / 2;
    const ey = (y1 + y2) / 2;
    const g = ctx.createLinearGradient(sx, sy, ex, ey);
    g.addColorStop(0, rgba('#fff2c4', shaft.alpha));
    g.addColorStop(0.5, rgba('#fff2c4', shaft.alpha * 0.42));
    g.addColorStop(1, rgba('#fff2c4', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawHaze(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef): void {
  const { color, alpha, y, height } = scene.haze;
  const top = Math.max(0, (y - height) * H);
  const bottom = Math.min(H, (y + height) * H);
  if (bottom <= top) return;
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.55, rgba(color, alpha));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, top, W, bottom - top);
}

function hillHeight(xNorm: number, layer: HillConfig): number {
  return (
    layer.base +
    layer.amp *
      (Math.sin(xNorm * layer.freq * TAU + layer.phase) * 0.55 +
        Math.sin(xNorm * layer.freq * 1.87 * TAU + layer.phase * 1.6 + 0.4) * 0.22 +
        Math.sin(xNorm * layer.freq * 0.47 * TAU + layer.phase * 0.7) * 0.33)
  );
}

function drawHill(ctx: CanvasRenderingContext2D, W: number, H: number, layer: HillConfig): void {
  const step = Math.max(8, W / 130);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W + step; x += step) {
    ctx.lineTo(x, hillHeight(clamp(x / W, 0, 1), layer) * H);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = layer.color;
  ctx.fill();

  // 山体顶部微亮、底部渐暗，增加层次
  ctx.clip();
  const top = (layer.base - layer.amp * 1.3) * H;
  const bodyGrad = ctx.createLinearGradient(0, top, 0, H);
  bodyGrad.addColorStop(0, 'rgba(255,255,255,0.055)');
  bodyGrad.addColorStop(0.35, 'rgba(255,255,255,0)');
  bodyGrad.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, top, W, H - top);
  ctx.restore();

  // 山脊线
  ctx.save();
  ctx.beginPath();
  for (let x = 0; x <= W + step; x += step) {
    const y = hillHeight(clamp(x / W, 0, 1), layer) * H;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

function drawValleyMist(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef, t: number): void {
  const configs: Partial<Record<PeriodId, { color: string; alpha: number; y: number; ry: number }>> = {
    dawn: { color: '#fff1e4', alpha: 0.25, y: 0.672, ry: 0.042 },
    lateNight: { color: '#9fb7ff', alpha: 0.1, y: 0.7, ry: 0.036 },
    evening: { color: '#c2a8e6', alpha: 0.13, y: 0.7, ry: 0.036 },
  };
  const cfg = configs[scene.variant];
  if (!cfg) return;
  for (let i = 0; i < 3; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const cx = ((((i * 0.36 + 0.08 + t * 0.0055 * dir * (0.7 + i * 0.15)) % 1.18) + 1.18) % 1.18 - 0.09) * W;
    const sway = Math.sin(t * 0.17 + i * 1.9) * 0.18 + 0.82;
    softEllipse(ctx, cx, H * (cfg.y + (i - 1) * 0.02), W * 0.34, H * cfg.ry, cfg.color, cfg.alpha * sway);
  }
}

function drawWater(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef, t: number): void {
  const water = scene.water;
  if (!water) return;
  const top = water.top * H;
  const height = H - top;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, W, height);
  ctx.clip();

  const base = ctx.createLinearGradient(0, top, 0, H);
  base.addColorStop(0, water.topColor);
  base.addColorStop(0.36, '#b87692');
  base.addColorStop(0.72, '#544a80');
  base.addColorStop(1, water.bottomColor);
  ctx.fillStyle = base;
  ctx.fillRect(0, top, W, height);

  // 落日倒影的光柱
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  softEllipse(ctx, water.glowX * W, top + height * 0.26, W * 0.16, height * 0.62, water.glowColor, 0.46);
  softEllipse(ctx, water.glowX * W, top + height * 0.12, W * 0.055, height * 0.34, '#fff0c8', 0.42);
  ctx.restore();

  const shimmers = getShimmers(scene);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const s of shimmers) {
    const y = top + 0.03 * height + s.y * height * 0.88;
    const x = (s.x + Math.sin(t * s.speed + s.phase) * 0.008) * W;
    const len = s.len * W * (0.68 + 0.32 * Math.sin(t * 0.5 + s.phase));
    const alpha = s.alpha * (0.55 + 0.45 * Math.sin(t * 0.72 + s.phase * 1.3));
    const color = s.warm ? '#ffe1ad' : '#ffd2d0';
    ctx.strokeStyle = rgba(color, alpha);
    ctx.lineWidth = s.thick * (0.72 + H / 3200);
    ctx.beginPath();
    ctx.moveTo(x - len / 2, y);
    ctx.lineTo(x + len / 2, y);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

function drawFlowers(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef, t: number): void {
  const rng = mulberry32(scene.seed * 71 + 3);
  const layers = [scene.hills[1], scene.hills[2]];
  const colors = ['#fff9ea', '#ffe38c', '#ffd2c4', '#f5edff'];
  const scale = 0.8 + Math.min(W, H) / 1700;
  ctx.save();
  for (const layer of layers) {
    for (let i = 0; i < 24; i++) {
      const xNorm = rng();
      const offs = 0.012 + rng() * 0.055;
      const color = colors[Math.floor(rng() * colors.length)];
      const r = (1.05 + rng() * 1.75) * scale;
      const hasCore = rng() > 0.52;
      const y = (hillHeight(xNorm, layer) + offs) * H;
      if (y > H * 0.965) continue;
      const x = xNorm * W + Math.sin(t * 0.5 + i * 1.3) * 1.1;
      ctx.fillStyle = rgba(color, 0.8);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      if (hasCore) {
        ctx.fillStyle = 'rgba(238,176,82,0.82)';
        ctx.beginPath();
        ctx.arc(x, y, r * 0.42, 0, TAU);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawBird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: number,
  size: number,
  flap: number,
  color: string,
  alpha: number,
): void {
  const lift = Math.sin(flap);
  const span = size * (0.92 + 0.08 * lift);
  const tipY = y - size * 0.42 * lift;
  const midY = y + size * 0.18;
  ctx.save();
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = Math.max(1.1, size * 0.15);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x - span * dir, tipY);
  ctx.quadraticCurveTo(x - span * 0.46 * dir, midY - size * 0.14, x, y);
  ctx.quadraticCurveTo(x + span * 0.46 * dir, midY - size * 0.14, x + span * dir, tipY);
  ctx.stroke();
  ctx.restore();
}

function drawBirds(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef, t: number): void {
  if (scene.birds <= 0) return;
  const list = getBirds(scene);
  const color = scene.variant === 'dusk' ? '#2b2147' : scene.variant === 'dawn' ? '#4b5679' : '#3f5d78';
  const baseAlpha = scene.variant === 'dusk' ? 0.64 : 0.5;
  const sizeScale = 0.75 + Math.min(W, H) / 1900;
  for (const bird of list) {
    const travel = ((((bird.baseX + t * bird.speed * bird.dir) % 1.25) + 1.25) % 1.25) - 0.12;
    const x = travel * W;
    const y = (bird.y + Math.sin(t * 0.22 + bird.phase) * 0.018) * H;
    if (x < -40 || x > W + 40) continue;
    drawBird(
      ctx,
      x,
      y,
      bird.dir,
      bird.size * sizeScale,
      t * 4.2 + bird.phase,
      color,
      baseAlpha * (0.62 + bird.depth * 0.38),
    );
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef, t: number): void {
  if (scene.particles === 'none') return;
  const list = getParticles(scene);
  const unit = 0.8 + Math.min(W, H) / 1800;

  if (scene.particles === 'fireflies') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of list) {
      const x = (p.x + 0.04 * Math.sin(t * 0.21 * p.drift + p.phase)) * W;
      const y = (p.y + 0.03 * Math.sin(t * 0.33 * p.drift + p.phase * 1.7)) * H;
      const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * p.speed * 1.7 + p.phase), 2);
      const r = p.r * unit + 0.3;
      softEllipse(ctx, x, y, r * 8, r * 8, '#ffd98a', 0.34 * blink);
      softEllipse(ctx, x, y, r * 3.4, r * 3.4, '#ffe9b0', 0.5 * blink);
      ctx.fillStyle = `rgba(255,244,206,${(0.9 * blink).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.72, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (scene.particles === 'seeds') {
    for (const p of list) {
      const x = ((((p.x + t * 0.012 * p.drift) % 1.15) + 1.15) % 1.15 - 0.075) * W;
      const yy = ((((p.y - t * 0.004 * p.drift) % 1) + 1) % 1) * H;
      const y = yy + Math.sin(t * 0.35 + p.phase) * 10;
      const alpha = 0.5 + 0.3 * Math.sin(t * 0.6 * p.drift + p.phase);
      const r = p.r * unit;
      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${(alpha * 0.62).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      for (let k = 0; k < 5; k++) {
        const a = k * (TAU / 5) + p.phase + t * 0.12;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * r * 2.6, y + Math.sin(a) * r * 2.6);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(255,255,255,${(alpha * 0.96).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.62, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  if (scene.particles === 'petals') {
    for (const p of list) {
      const x = ((((p.x + t * 0.014 * p.drift) % 1.12) + 1.12) % 1.12 - 0.06) * W;
      const yy = ((((p.y + t * 0.009 * p.drift) % 1.08) + 1.08) % 1.08 - 0.04) * H;
      const y = yy + Math.sin(t * 0.5 + p.phase) * 14;
      const angle = p.phase + t * 0.3 * p.drift;
      const r = p.r * unit;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = `rgba(255,233,225,${(0.58 + 0.22 * Math.sin(t * 0.7 + p.phase)).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.7, r * 0.78, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  // motes：凌晨 / 黄昏的细小光尘
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of list) {
    const x = (p.x + 0.025 * Math.sin(t * 0.16 * p.drift + p.phase)) * W;
    const y = ((((p.y - t * 0.006 * p.drift) % 1.05) + 1.05) % 1.05) * H;
    const twinkle = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * p.speed + p.phase), 2);
    const r = p.r * unit;
    const color = scene.variant === 'dusk' ? '#ffe2b0' : '#c9d8ff';
    softEllipse(ctx, x, y, r * 4.5, r * 4.5, color, 0.24 * twinkle);
    ctx.fillStyle = rgba(color, 0.62 * twinkle);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawScene(ctx: CanvasRenderingContext2D, W: number, H: number, scene: SceneDef, t: number): void {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // 天空渐变
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, scene.sky[0]);
  sky.addColorStop(0.5, scene.sky[1]);
  sky.addColorStop(1, scene.sky[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  for (const glow of scene.ambient) {
    softEllipse(ctx, glow.x * W, glow.y * H, glow.r * Math.max(W, H), glow.r * Math.max(W, H), glow.color, glow.alpha);
  }

  drawMilkyWay(ctx, W, H, scene);
  drawStars(ctx, W, H, scene, t);
  drawConstellations(ctx, W, H, scene);
  if (scene.variant === 'lateNight') drawAurora(ctx, W, H, t);
  drawShootingStars(ctx, W, H, t, scene);

  drawCelestial(ctx, W, H, scene, t);
  drawClouds(ctx, W, H, scene, t);
  if (scene.variant === 'afternoon') drawLightShafts(ctx, W, H, scene, t);

  drawHaze(ctx, W, H, scene);

  if (scene.water) {
    // 黄昏湖面：远山、中景山、湖水、近岸剪影
    drawHill(ctx, W, H, scene.hills[0]);
    drawHill(ctx, W, H, scene.hills[1]);
    drawWater(ctx, W, H, scene, t);
    if (scene.hills[2]) drawHill(ctx, W, H, scene.hills[2]);
  } else {
    scene.hills.forEach((layer, index) => {
      drawHill(ctx, W, H, layer);
      if (index === 1) drawValleyMist(ctx, W, H, scene, t);
    });
  }

  if (scene.variant === 'afternoon') drawFlowers(ctx, W, H, scene, t);
  drawBirds(ctx, W, H, scene, t);
  drawParticles(ctx, W, H, scene, t);

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 画布渲染器                                                           */
/* ------------------------------------------------------------------ */

export interface SkyBackgroundOptions {
  initialScene: SceneDef;
  /** 场景切换过渡时长（毫秒） */
  transitionMs?: number;
}

export class SkyBackground {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bufferA: HTMLCanvasElement;
  private bufferB: HTMLCanvasElement;
  private ctxA: CanvasRenderingContext2D | null;
  private ctxB: CanvasRenderingContext2D | null;

  private width = 0;
  private height = 0;
  private dpr = 1;

  private target: SceneDef;
  private previous: SceneDef | null = null;
  private transitionMs: number;
  private transitionStart = 0;

  private rafId = 0;
  private running = false;
  private reduceMotion = false;
  private resizeHandler: () => void;
  private visibilityHandler: () => void;

  constructor(canvas: HTMLCanvasElement, options: SkyBackgroundOptions) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D 不可用');
    this.ctx = ctx;
    this.target = options.initialScene;
    this.transitionMs = options.transitionMs ?? 2800;

    this.bufferA = document.createElement('canvas');
    this.bufferB = document.createElement('canvas');
    this.ctxA = this.bufferA.getContext('2d', { alpha: false });
    this.ctxB = this.bufferB.getContext('2d', { alpha: false });

    this.reduceMotion =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.resizeHandler = () => {
      this.resize();
      this.renderOnce(performance.now());
    };
    this.visibilityHandler = () => {
      if (document.hidden) {
        this.cancelLoop();
      } else if (this.running) {
        this.scheduleLoop();
      }
    };
    window.addEventListener('resize', this.resizeHandler, { passive: true });
    document.addEventListener('visibilitychange', this.visibilityHandler);

    this.resize();
  }

  private resize(): void {
    const W = Math.max(1, window.innerWidth);
    const H = Math.max(1, window.innerHeight);
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = Math.min(rawDpr, 2, 3200 / Math.max(W, H));
    this.width = W;
    this.height = H;
    this.dpr = Math.max(1, dpr);

    const pixelW = Math.round(W * this.dpr);
    const pixelH = Math.round(H * this.dpr);
    for (const c of [this.canvas, this.bufferA, this.bufferB]) {
      if (c.width !== pixelW) c.width = pixelW;
      if (c.height !== pixelH) c.height = pixelH;
    }
  }

  start(): void {
    this.running = true;
    if (this.reduceMotion) {
      this.renderOnce(performance.now());
      return;
    }
    this.scheduleLoop();
  }

  stop(): void {
    this.running = false;
    this.cancelLoop();
  }

  destroy(): void {
    this.stop();
    window.removeEventListener('resize', this.resizeHandler);
    document.removeEventListener('visibilitychange', this.visibilityHandler);
  }

  private scheduleLoop(): void {
    if (this.rafId) return;
    const tick = (now: number) => {
      this.rafId = 0;
      if (!this.running || document.hidden) return;
      this.renderOnce(now);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private cancelLoop(): void {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  /** 切换到新的时段场景；返回是否真的发生了切换 */
  setScene(scene: SceneDef): boolean {
    if (scene.id === this.target.id) return false;
    if (this.reduceMotion) {
      this.target = scene;
      this.previous = null;
      this.renderOnce(performance.now());
      return true;
    }
    this.previous = this.target;
    this.target = scene;
    this.transitionStart = performance.now();
    if (!this.running) this.renderOnce(performance.now());
    return true;
  }

  getTargetScene(): SceneDef {
    return this.target;
  }

  private prepareContext(ctx: CanvasRenderingContext2D): void {
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private renderOnce(nowMs: number): void {
    const { ctx, width: W, height: H, dpr } = this;
    const t = nowMs / 1000;
    const prev = this.previous;

    let mix = 1;
    if (prev) {
      const raw = clamp((nowMs - this.transitionStart) / this.transitionMs, 0, 1);
      mix = raw * raw * (3 - 2 * raw);
    }

    if (!prev || mix >= 1) {
      this.previous = null;
      this.prepareContext(ctx);
      drawScene(ctx, W, H, this.target, t);
      return;
    }

    const ctxA = this.ctxA;
    const ctxB = this.ctxB;
    if (!ctxA || !ctxB) {
      this.prepareContext(ctx);
      drawScene(ctx, W, H, this.target, t);
      return;
    }

    this.prepareContext(ctxA);
    drawScene(ctxA, W, H, prev, t);
    this.prepareContext(ctxB);
    drawScene(ctxB, W, H, this.target, t);

    // 两张完整场景按平滑曲线叠化
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.bufferA, 0, 0);
    ctx.globalAlpha = mix;
    ctx.drawImage(this.bufferB, 0, 0);
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}
