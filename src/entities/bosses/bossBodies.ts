/**
 * Each boss's body where its weak points sit (#1188): the sizes `bossSpecs.ts` builds the weak points from, kept here,
 * pure and small, so the core (which scores every boss) carries them and not the bosses' motion modules, which load
 * with their worlds. Each motion module builds on its boss's entry.
 */
import { GYM_SCALE } from '@/levels/environments/biomes/gym/scale'

type V3 = readonly [number, number, number]

// ── The Kraken: `krakenMotion.ts` ──

export const KRAKEN_TENTACLE = {
  count: 5,
  segments: 10,
  segLen: 34,
  baseRadius: 54,
  tipRadius: 10,
  /** Segment whose rider-facing side carries the sucker pad. */
  padSegment: 6,
  stagger: 0.35,
  riseS: 1.5,
  /** Up this long after the rise unless it falls behind the rider first. */
  upS: 6.5,
  sinkS: 1,
  gapS: 0.6,
  /** Slam starts after the rise begins, plus `slamSpread` × the tentacle's seed so they take turns. */
  slams: [2.4, 5.4],
  slamSpread: 0.4,
  windupS: 0.5,
  strikeS: 0.25,
  holdS: 0.35,
  recoverS: 0.9,
  /** Total bend (radians from vertical at the tip): swaying, wound up, slammed onto the water. */
  sway: 0.28,
  windup: -0.55,
  slam: 3.2,
  /** At rest the tip hooks back towards the rider; it unfurls as the tentacle bends over. */
  curl: -1.1,
} as const

export const KRAKEN_HEAD = {
  riseS: 1.8,
  upS: 7,
  sinkS: 1.2,
  /** The run ends 2 s after the kill (`BOSS_KILL_HOLD_SECONDS`): the last of it is still going under then (#2287). */
  defeatSinkS: 3,
  gapS: 0.4,
  rx: 230,
  ry: 150,
  rz: 190,
  /** Below the water when down (the mantle's top included); bobs this much when up. */
  depth: 240,
  bob: 7,
  /** Eye on the rider-facing side of the dome, above the water. */
  eyeUp: 74,
  eyeOut: 170,
  eyeRadius: 50,
} as const

// ── The Giant Scorpion: `scorpionMotion.hot.ts` ──

export const SCORPION_TAIL = {
  segments: 4,
  segLen: 110,
  radii: [46, 42, 38, 34] as const,
  /** Radians from vertical towards the head. */
  rest: [-0.6, -0.05, 0.55, 1.15] as const,
  stingerBend: 0.75,
  lunge: [0.75, 0.55, 0.35, 0.2] as const,
  stingerLunge: 0.5,
  windup: -0.35,
  sway: 0.06,
} as const

// ── The Yeti: `yetiMotion.hot.ts` ──

export const YETI_BODY = {
  shoulder: [215, 680, 0] as const,
  /**
   * +x side (mirrored): hanging, raised before its chest in a roar, wound up behind its shoulder, thrown forward. The roar
   * holds them at its chest and the wind-up at its shoulder, not over its head (#2005): raised overhead they stood at the
   * top of the rider's frame for half of each first-phase window, so the open fists were off the middle of the view.
   */
  fistRest: [300, 410, 110] as const,
  fistRoar: [330, 470, 190] as const,
  fistBack: [240, 540, -190] as const,
  fistForward: [180, 560, 300] as const,
  elbowOut: 70,
  elbowBack: 50,
  upperArmRadius: 62,
  forearmRadius: 56,
  head: [0, 790, 20] as const,
  roarTilt: 0.45,
  chest: [0, 560, 150] as const,
} as const

// ── The Magma Titan: `titanMotion.hot.ts` ──

export const TITAN_BODY = {
  /** Arms hang from here (+x side, mirrored). */
  shoulder: [400, 1010, 0] as const,
  armLength: 760,
  head: [0, 1230, 110] as const,
  /** Weak points: the vents on its shoulders, the heart in its chest, the crown of lava on its head. */
  vent: [370, 1200, 10] as const,
  heart: [0, 860, 165] as const,
  crown: [0, 1385, 100] as const,
} as const

// ── The Medusa: `medusaMotion.ts` ──

/**
 * Her size against the hall: she is modelled (everything in this module) at the hall's first scale, `GYM_SCALE` 16;
 * `Medusa.tsx` scales her root, her offsets from the hub and her snakes' hit spheres by this, so she keeps her size
 * against the star when the hall grows (#592).
 */
export const MEDUSA_SIZE = GYM_SCALE / 16

export interface SnakeSlot {
  /** Where it grows from the curls. */
  root: V3
  /** Unit direction it grows in. */
  out: V3
  length: number
  /** Body radius at the root (it tapers to `0.4×` at the head). */
  radius: number
  phase: number
  /** Seconds per strike, and where in its cycle it starts, so the snakes take turns. */
  period: number
  offset: number
}

/** `(x, y, z)` scaled to unit length. */
export const norm = (x: number, y: number, z: number): V3 => {
  const l = Math.hypot(x, y, z)
  return [x / l, y / l, z / l]
}

const slot = (root: V3, out: V3, phase: number, period: number, offset: number, length = 120, radius = 17): SnakeSlot => ({
  root, out: norm(...out), length, radius, phase, period, offset,
})

/**
 * Four from the sides of her curls first, four more (faster) from below and atop them, the two of her stare over her
 * brow (#1752), then the crown snake: it dips forwards over her brow before it rears, so its head stands low enough
 * over hers to stay in the rider's view (#856). The two atop her curls and the two of her stare hang forwards and down
 * before they rear, so their heads stand either side of her face, not at the top of the frame (#2032). Of the first four, the
 * two on her left (+x) open first, while the ride faces her: from ~43.5 s it swings away and they leave the middle of the view (#2260).
 */
export const SNAKE_SLOTS: readonly SnakeSlot[] = [
  slot([95, 75, 15], [0.85, 0.45, 0.35], 0, 3, 1.5),
  slot([-95, 75, 15], [-0.85, 0.45, 0.35], 0, 3, 0),
  slot([62, 135, 10], [0.5, 0.8, 0.35], 0, 3, 0.75),
  slot([-62, 135, 10], [-0.5, 0.8, 0.35], 0, 3, 2.25),
  slot([112, 15, 0], [0.95, 0.05, 0.35], 1, 2.2, 0.3),
  slot([-112, 15, 0], [-0.95, 0.05, 0.35], 1, 2.2, 1.4),
  slot([30, 158, 0], [0.4, -0.6, 0.7], 1, 2.2, 0.85),
  slot([-30, 158, 0], [-0.4, -0.6, 0.7], 1, 2.2, 1.95),
  slot([46, 106, 48], [0.45, -0.55, 0.7], 2, 2.4, 0.4, 120, 19),
  slot([-46, 106, 48], [-0.45, -0.55, 0.7], 2, 2.4, 1.6, 120, 19),
  slot([0, 172, -5], [0, -0.26, 0.97], 3, 2.6, 0.6, 130, 25),
]

// ── The Temple Guardian: `guardianMotion.hot.ts` ──

/** Its local frame: the ground it tears out of at y 0, +z its face; head and shoulders out of the ground, ~780 tall. */
export const GUARDIAN_BODY = {
  /** Its arms hang from here (+x side, mirrored), down to the fists it slams. */
  shoulder: [360, 330, 20] as const,
  armLength: 280,
  /** The head's centre, on its neck. */
  head: [0, 520, 40] as const,
  /** Weak points: the two glyphs on its chest, its eyes; its brow, where its heart goes when it rears up (#1419). */
  chestGlyph: [150, 262, 186] as const,
  eye: [95, 515, 186] as const,
  brow: [0, 620, 230] as const,
  /** Its heart (#1419), set in the back wall of its throat (`GUARDIAN_THROAT`), facing the car riding in. */
  heart: [0, 430, 42] as const,
} as const
