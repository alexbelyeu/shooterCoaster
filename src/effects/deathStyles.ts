/**
 * Per-enemy-type death effects drawn by the pooled `ParticleExplosion`; pure, so unit-tested. A style only one world uses
 * (a boss's parts, a set piece's burst) goes in `worldDeathStyles/<world>.ts`, so it loads in that world's chunk (#1712).
 */
import type { Quaternion, Vector3 } from 'three'
import type { EnemyType } from '@/types/level'
import type { KillSound } from '@/audio/sfxDesign'
import type { Vec3 } from '@/utils/vec3'
import { DUST_CHALK, DUST_DARK, DUST_GREY, DUST_LIGHT, REPAIR_BODY, REPAIR_GLOW } from '@/entities/enemies/enemyPalette'

/** `chunk` layers draw in the lit chunk mesh, `dust` as soft camera-facing puffs (#2006); every other shape is a stretched unlit box. */
export type ParticleShape = 'spark' | 'mote' | 'confetti' | 'feather' | 'drop' | 'chunk' | 'dust'

export interface DeathLayer {
  shape: ParticleShape
  count: number
  /** Each particle picks one. */
  colors: readonly string[]
  /** Colour multiplier for unlit shapes; above ~1.5 it blooms. */
  glow: number
  /** World units / s, in a random direction. */
  speed: readonly [number, number]
  /** Added upward launch speed, units / s. */
  up: number
  /** Velocity decay rate, 1 / s. */
  drag: number
  /** Units / s²; negative rises (smoke, motes). */
  gravity: number
  size: number
  /** Largest tumble rate, rad / s. */
  spin: number
  /** Fraction of the lifetime spent at full size before shrinking away. */
  hold: number
  /** Turns the layer's particles into a figure (a world's Showstopper) facing the rider, or upright if it swirls. */
  form?: BlastForm
  /** Turns its particles about the world's upright through the burst's centre, rad / s. */
  swirl?: number
}

/**
 * Moves `v`, a random point in the unit circle, to the layer's particle `p`'s place in a figure of radius 1
 * (x right, y up, z to the rider). Returns its roll, rad; none points it outward.
 */
export type BlastForm = (p: number, jitter: () => number, v: Vec3) => number | void

export interface DeathStyle {
  layers: readonly DeathLayer[]
  /** Seconds of game time. */
  lifetime: number
  /** Multiplies every layer's speed, up, gravity and size. */
  scale: number
  /** Emitted this far above the enemy's origin (ground enemies stand on it); 0 when left out. */
  lift?: number
  /** Peak intensity of the pool's one flash light; no flash when left out. */
  flash?: number
  flashColor?: string
  sound: KillSound
  /** What the e2e death probe calls a style kept out of this table (one a world's chunk ships: the thunderhead's, #1401). */
  name?: string
}

/**
 * Concurrent explosions; unlit particles, chunks and dust puffs per explosion. The Magma Titan's defeat, the busiest moment,
 * takes 9 (its crown, 4 confetti, 4 break bursts): 10 leaves one for a kill alongside (`deathStyles.test.ts`).
 */
const scaledFrom = new WeakMap<DeathStyle, DeathStyle>()

/** A scaled enemy's copy of its type's style (EnemyBase `scale`): remembers the original, so the e2e hook still names it by type. */
export function scaleDeathStyle(style: DeathStyle, scale: number): DeathStyle {
  if (scale === 1) return style
  const copy = { ...style, scale: style.scale * scale }
  scaledFrom.set(copy, style)
  return copy
}

/** The style a `scaleDeathStyle` copy came from, or the style itself. */
export function unscaledDeathStyle(style: DeathStyle): DeathStyle {
  return scaledFrom.get(style) ?? style
}

export const DEATH_SLOTS = 10
export const GLOW_PER_SLOT = 48
export const CHUNKS_PER_SLOT = 12
export const DUST_PER_SLOT = 16

/** e2e `holdFeedback`: an explosion stops ageing at this fraction of its lifetime (spread out, still full size). */
export const HOLD_LIFE = 0.22

export const SHAPE_STRETCH: Record<ParticleShape, readonly [number, number, number]> = {
  spark: [1, 1, 1],
  mote: [1, 1, 1],
  confetti: [1, 0.65, 0.1],
  feather: [0.3, 1.4, 0.06],
  drop: [0.5, 1.3, 0.5],
  chunk: [1, 0.8, 0.9],
  dust: [1, 1, 1],
}

/** The pool's mesh a layer draws in. */
export type ParticleSetName = 'glow' | 'chunks' | 'dust'

export function particleSet(layer: DeathLayer): ParticleSetName {
  return layer.shape === 'chunk' ? 'chunks' : layer.shape === 'dust' ? 'dust' : 'glow'
}

/** Offset from the origin after `t` s: exponential drag on the launch velocity, plus gravity (ignoring drag). */
export function particleOffset(out: Vec3, v: Vec3, drag: number, gravity: number, t: number): Vec3 {
  const f = drag > 0 ? (1 - Math.exp(-drag * t)) / drag : t
  out.x = v.x * f
  out.y = v.y * f - 0.5 * gravity * t * t
  out.z = v.z * f
  return out
}

/** Size factor at `life` (0–1): 1 until `hold`, then linearly to 0. */
export function sizeAt(life: number, hold: number): number {
  if (life <= hold) return life < 0 ? 0 : 1
  if (life >= 1) return 0
  return 1 - (life - hold) / (1 - hold)
}

/** The flash light's rise and fall (s). It used to be gone 0.15 s after the kill: a light popping on and off within a frame
 *  or two, which lit the ground round a kill for one step and read as flicker (#2007). Now it fades out over ~0.3 s. */
export const FLASH_RISE = 0.04
export const FLASH_FALL = 0.3

/** The flash light's intensity `age` s into a burst whose peak is `peak`: up over `FLASH_RISE`, then easing out over `FLASH_FALL`. */
export function flashIntensity(age: number, peak: number): number {
  if (age <= 0) return 0
  if (age < FLASH_RISE) return peak * (age / FLASH_RISE)
  const left = 1 - (age - FLASH_RISE) / FLASH_FALL
  return left > 0 ? peak * left * left : 0
}

/** The widest an unlit burst piece's side is drawn, as a share of the frame's longer side: a cube's corners then span 6%. */
export const NEAR_PIECE_SHARE = 0.035

/**
 * The largest an unlit piece may be `depth` in front of the camera (#2465: a jellyfish popped beside the car threw slabs over
 * a third of the view); 0 at the lens and behind it. `zoom` is the smaller focal term of the camera's projection matrix.
 */
export function nearSizeCap(depth: number, zoom: number): number {
  return Math.max(0, (2 * NEAR_PIECE_SHARE * depth) / zoom)
}

/** A dust puff's size (× its own) at `life` (0–1): it pops in, swells as it drifts and shrinks away after `hold`. */
export function dustSize(life: number, hold: number): number {
  return Math.min(1, life * 12) * (0.55 + 0.9 * Math.sqrt(Math.max(life, 0))) * sizeAt(life, hold)
}

/** While e2e holds feedback, ageing stops at `HOLD_LIFE` (never rewinds). */
export function nextAge(age: number, dt: number, lifetime: number, held: boolean): number {
  if (!held) return age + dt
  const holdAt = lifetime * HOLD_LIFE
  return age >= holdAt ? age : Math.min(age + dt, holdAt)
}

/** What `explode()` needs to know of a pool slot. */
export interface SlotState {
  active: boolean
  /** Expired, its instances not yet zeroed (that happens on the next frame). */
  needsZero: boolean
  /** Activation order; the lowest is stolen first. */
  serial: number
}

/**
 * The slot a new death takes: the first idle one, else the oldest. `clear` says its instances still hold the
 * last death's matrices (stolen, or expired this frame), so they must be zeroed before the new style launches
 * fewer of them (#228).
 */
export function pickDeathSlot(slots: readonly SlotState[]): { index: number; clear: boolean } {
  let index = slots.findIndex((slot) => !slot.active)
  if (index < 0) {
    index = 0
    for (let i = 1; i < slots.length; i++) if (slots[i].serial < slots[index].serial) index = i
  }
  const slot = slots[index]
  return { index, clear: slot.active || slot.needsZero }
}

/**
 * Slots the pool draws: up to the highest live one (at least one, so the programs stay in use). `pickDeathSlot` fills
 * the lowest free slot first, so an idle pool draws one slot's instances instead of all `DEATH_SLOTS` at zero scale.
 */
export function drawnSlots(slots: readonly SlotState[]): number {
  for (let i = slots.length - 1; i > 0; i--) if (slots[i].active) return i + 1
  return 1
}

/** A burst layer with the defaults filled in (the world chunks' own styles build theirs with it). */
export const layer = (l: Partial<DeathLayer> & Pick<DeathLayer, 'shape' | 'count' | 'colors' | 'speed'>): DeathLayer => ({
  glow: 1, up: 0, drag: 2.5, gravity: 0, size: 2, spin: 0, hold: 0, ...l,
})

/** What a Showstopper's figures are drawn at, world units from centre to edge, at scale 1. */
export const FIGURE_RADIUS = 50

/** Puts `v` at (`r`, `a` rad) in a figure and returns the roll that points it outward, turned by `lean`. */
export function polar(v: Vec3, r: number, a: number, lean = 0): number {
  v.x = r * Math.cos(a)
  v.y = r * Math.sin(a)
  return a - Math.PI / 2 + lean
}

/** `form` in world axes, turned to the rider by the camera's `face`; a figure that swirls stands upright instead, so it turns on its foot. */
export function placeInFigure(l: DeathLayer, form: BlastForm, p: number, jitter: () => number, v: Vector3, face: Quaternion): number {
  const roll = form(p, jitter, v) ?? Math.atan2(v.y, v.x) - Math.PI / 2
  if (!l.swirl) v.applyQuaternion(face)
  return roll
}

/** A layer of a world's Showstopper, a pool slot's worth of particles: its drag flings them into the figure in ~0.3 s, where they hang. */
export const figure = (shape: ParticleShape, colors: readonly string[], size: number, form?: BlastForm, more?: Partial<DeathLayer>): DeathLayer =>
  layer({ shape, count: shape === 'dust' ? DUST_PER_SLOT : shape === 'chunk' ? CHUNKS_PER_SLOT : GLOW_PER_SLOT, colors, size, form, glow: 1.2, drag: 8, speed: [FIGURE_RADIUS * 7.6, FIGURE_RADIUS * 8.4], hold: 0.6, ...more })

const FIRE = layer({ shape: 'spark', count: 30, colors: ['#ff5a2a', '#ffaa22'], glow: 3, speed: [10, 110], drag: 2.4, size: 2.4 })

/** The pre-#29 fireball, in gold. */
export const BOSS_PART_DEATH_STYLE: DeathStyle = {
  layers: [
    { ...FIRE, colors: ['#ffd700', '#ffb020'] },
    layer({ shape: 'spark', count: 15, colors: ['#ffffff'], glow: 4, speed: [60, 180], up: 90, drag: 1.2, gravity: 200, size: 0.6 }),
  ],
  lifetime: 1.5, scale: 1, flash: 8, flashColor: '#ffaa44', sound: 'pop',
}

/** The Kraken's splashes (pads, slams, surfacing, the head going down): a shark's splash, over twice the size, in the ocean's foam and cyan. */
export const KRAKEN_SPLASH_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'drop', count: 40, colors: ['#ffffff', '#c8f8ff', '#5fe8f8'], glow: 1.9, speed: [15, 55], up: 95, drag: 0.5, gravity: 150, size: 3.5, hold: 0.6 }),
    layer({ shape: 'mote', count: 8, colors: ['#eafcff', '#9ff4ff'], glow: 1.4, speed: [20, 50], drag: 2.5, size: 4, hold: 0.3 }),
  ],
  lifetime: 1.8, scale: 2.4, sound: 'splash',
}

/** A jellyfish popped at full charge (#1374): drops flung twice as far as an ordinary one's motes, in its charge's cyan, with a spark ring. */
export const JELLY_CHARGED_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'drop', count: 34, colors: ['#bff8ff', '#7af0ff', '#3fc4ff', '#ff7ae0'], glow: 1.6, speed: [10, 50], drag: 1.6, gravity: -14, size: 3.4, hold: 0.35 }),
    layer({ shape: 'spark', count: 14, colors: ['#ffffff', '#bff8ff'], glow: 4, speed: [70, 120], drag: 2.2, size: 1.2, hold: 0.1 }),
  ],
  lifetime: 2.2, scale: 2, flash: 9, flashColor: '#bff8ff', sound: 'hiss',
}

/** Level 1's runaway wheel (#1372) through a stall or into the carousel: lawn dust and splinters of painted board. */
export const PARK_DUST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'dust', count: 10, colors: ['#c8b48a', '#b39d72', '#d9c9a3'], glow: 0.9, speed: [10, 32], up: 14, drag: 1.8, gravity: 5, size: 16, spin: 1, hold: 0.2 }),
    layer({ shape: 'chunk', count: 10, colors: ['#ff4444', '#ffaa00', '#f5e6c8', '#8b5a2b'], speed: [30, 80], up: 90, drag: 0.5, gravity: 170, size: 5, spin: 8, hold: 0.7 }),
  ],
  lifetime: 1.3, scale: 4, sound: 'crunch',
}

/** The Golden Blimp down: soft dust and small gold and crimson splinters (the park dust at this size filled the view with flat slabs, #2256). */
export const BLIMP_CRASH_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'dust', count: 14, colors: ['#c8b48a', '#b39d72', '#d9c9a3'], glow: 0.9, speed: [40, 190], up: 70, drag: 1.8, gravity: 10, size: 100, spin: 1, hold: 0.4 }),
    layer({ shape: 'chunk', count: 10, colors: ['#d9a521', '#c8102e', '#8b5a2b'], speed: [90, 260], up: 200, drag: 0.5, gravity: 260, size: 11, spin: 8, hold: 0.7 }),
  ],
  lifetime: 2.4, scale: 1, sound: 'crunch',
}

/** The runaway wheel's axle giving: a puff of steam off the hub and a few sparks. */
export const AXLE_STEAM_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 30, colors: ['#f2f2f2', '#dcdcdc', '#c8c8c8'], glow: 1.1, speed: [10, 50], up: 25, drag: 2, gravity: -14, size: 10, hold: 0.5 }),
    layer({ shape: 'spark', count: 10, colors: ['#ffd27a', '#ffb347'], glow: 3, speed: [60, 140], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.6, scale: 3, flash: 1.5, flashColor: '#ffe0a0', sound: 'snap',
}

const BALLOON_CONFETTI = ['#ff3b6b', '#ffd23f', '#3bc9ff', '#7dff6a', '#c86bff']
const BALLOON_POP = (colors: readonly string[], sparkColors: readonly string[]): readonly DeathLayer[] => [
  layer({ shape: 'confetti', count: 40, colors, glow: 1.6, speed: [30, 90], up: 20, drag: 3, gravity: 18, size: 5, spin: 9, hold: 0.6 }),
  layer({ shape: 'spark', count: 8, colors: sparkColors, glow: 4, speed: [80, 140], drag: 4, size: 1.6 }),
]

/** A golden bonus balloon: the balloon's pop in gold leaf, with a warmer, brighter flash. */
export const GOLDEN_BALLOON_DEATH_STYLE: DeathStyle = {
  layers: BALLOON_POP(['#ffd700', '#ffc21a', '#ffe680', '#e0a010'], ['#fff4c0']),
  lifetime: 1.8, scale: 1, flash: 5, flashColor: '#ffcc44', sound: 'pop',
}

/** A shot mirror in the Hall of Mirrors (#1369): silver glass shards and a glint, at the tube's small scale. */
export const MIRROR_SHATTER_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'confetti', count: 26, colors: ['#eef4ff', '#c8d4e8', '#9fb0c8', '#ffffff'], glow: 1.6, speed: [40, 120], up: 20, drag: 1.8, gravity: 160, size: 5, spin: 12, hold: 0.5 }),
    layer({ shape: 'spark', count: 8, colors: ['#ffffff', '#dff0ff'], glow: 3, speed: [60, 140], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.4, scale: 0.12, flash: 2, flashColor: '#dff0ff', sound: 'shatter',
}

/** A shot glancing off a boss's shut weak point (#1889): a few white sparks, no damage. */
export const BOSS_GLANCE_DEATH_STYLE: DeathStyle = {
  layers: [layer({ shape: 'spark', count: 10, colors: ['#ffffff', '#ffe0a0'], glow: 4, speed: [90, 170], drag: 4, size: 1.8 })],
  lifetime: 0.5, scale: 1, flash: 1.5, flashColor: '#ffe0a0', sound: 'snap',
}

/** The hidden golden target (#1304): a ring of gold sparks flung wide, then the gold leaf, brighter than a golden balloon's pop. */
export const GOLDEN_TARGET_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 16, colors: ['#fff4c0', '#ffd700'], glow: 5, speed: [140, 240], drag: 3, size: 2 }),
    layer({ shape: 'confetti', count: 32, colors: ['#ffd700', '#ffc21a', '#ffe680', '#e0a010'], glow: 2, speed: [40, 120], up: 30, drag: 3, gravity: 18, size: 5, spin: 9, hold: 0.6 }),
  ],
  lifetime: 1.8, scale: 1, flash: 6, flashColor: '#ffdd55', sound: 'pop',
}

/**
 * A boss's defeat: a fairground confetti shower. One slot holds 48 pieces, so `BossBase` fires it at each of
 * `BOSS_DEFEAT_BURST_OFFSETS` (4 of the pool's `DEATH_SLOTS`) to spread ~190 pieces across the boss. No flash, no sound
 * of its own: the defeat's sting plays it.
 */
export const BOSS_DEFEAT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({
      shape: 'confetti', count: 48, colors: ['#ff3355', '#ffd23f', '#33c3ff', '#7cff4f', '#ff7a1a', '#c86bff', '#ffffff'],
      glow: 1.2, speed: [120, 380], up: 160, drag: 1, gravity: 70, size: 12, spin: 14, hold: 0.8,
    }),
  ],
  lifetime: 3.2, scale: 1, sound: 'pop',
}

/** Where `BOSS_DEFEAT_DEATH_STYLE` bursts, around the boss body's centre (world axes). */
export const BOSS_DEFEAT_BURST_OFFSETS: readonly Vec3[] = [
  { x: -150, y: 30, z: 0 },
  { x: -50, y: -30, z: 30 },
  { x: 50, y: 30, z: -30 },
  { x: 150, y: -30, z: 0 },
]

export const SNOW_CRUMBLE = (ice: string): readonly DeathLayer[] => [
  // The puff (#1343): a soft cloud of powder that hangs where it stood.
  layer({ shape: 'mote', count: 12, colors: ['#ffffff', '#eef4ff'], glow: 1.1, speed: [6, 24], up: 18, drag: 2.6, gravity: -5, size: 9, hold: 0.5 }),
  layer({ shape: 'chunk', count: 9, colors: ['#f4f8ff', '#e2ecf8', ice], speed: [25, 70], up: 30, drag: 0.8, gravity: 140, size: 5.5, spin: 6, hold: 0.7 }),
  layer({ shape: 'mote', count: 28, colors: ['#ffffff', '#dbe9ff'], glow: 1.3, speed: [10, 60], drag: 2.2, gravity: -6, size: 3, hold: 0.2 }),
]

/** A shot snowball: a snowman's crumble, a little smaller, from its centre. */
export const SNOWBALL_DEATH_STYLE: DeathStyle = {
  layers: SNOW_CRUMBLE('#9fd8ff'), lifetime: 1.5, scale: 1.4, sound: 'crunch',
}

/** The Yeti's broken fists: navy knuckle chunks and fur in a burst of snow, with an ice-blue glint. */
export const YETI_PART_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 10, colors: ['#1d2a4a', '#2c3c62', '#e8eef7'], speed: [30, 85], up: 50, drag: 0.6, gravity: 160, size: 6, spin: 8, hold: 0.7 }),
    layer({ shape: 'mote', count: 30, colors: ['#ffffff', '#dbe9ff', '#b8cce4'], glow: 1.3, speed: [10, 65], up: 12, drag: 2.2, gravity: -4, size: 5, hold: 0.25 }),
    layer({ shape: 'spark', count: 10, colors: ['#8fe0ff'], glow: 3, speed: [60, 140], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.7, scale: 2.2, flash: 3, flashColor: '#a8e4ff', sound: 'crunch',
}

/** Snow kicked up where the Yeti climbs out, lands from a lope or falls: big slow motes and clods, no flash. */
export const SNOW_BURST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 40, colors: ['#ffffff', '#eef4ff', '#dbe7f6'], glow: 1.1, speed: [15, 70], up: 45, drag: 1.8, gravity: 20, size: 7, hold: 0.45 }),
    layer({ shape: 'chunk', count: 8, colors: ['#e8eef7', '#c9d6e8'], speed: [25, 70], up: 80, drag: 0.5, gravity: 170, size: 5, spin: 5, hold: 0.7 }),
  ],
  lifetime: 1.9, scale: 3, sound: 'crunch',
}

/** A frozen snowman breaking out of the ice cave's wall (#1382, `IceCave.tsx`): ice shards and snow off the wall, a cold blue flash. */
export const ICE_BREAK_OUT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 10, colors: ['#cfeaff', '#9fd8ff', '#f4f8ff'], speed: [40, 110], up: 40, drag: 0.6, gravity: 160, size: 6, spin: 9, hold: 0.7 }),
    layer({ shape: 'mote', count: 28, colors: ['#ffffff', '#dbe9ff'], glow: 1.3, speed: [10, 60], drag: 2.2, gravity: -6, size: 3, hold: 0.2 }),
    layer({ shape: 'spark', count: 10, colors: ['#bfe6ff', '#8fe0ff'], glow: 3, speed: [60, 150], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.1, scale: 2.2, flash: 3, flashColor: '#bfe6ff', sound: 'crunch',
}

/** Flash Freeze (#1381): an ice statue shot (or a flier's meeting the snow) bursts into clear blue shards with a cold glint. */
export const ICE_SHATTER_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 12, colors: ['#bfe8ff', '#8fd0f5', '#e8f8ff'], speed: [35, 95], up: 40, drag: 0.5, gravity: 170, size: 5, spin: 11, hold: 0.7 }),
    layer({ shape: 'confetti', count: 18, colors: ['#e8f8ff', '#a8e4ff'], glow: 1.8, speed: [30, 90], drag: 2.4, gravity: 60, size: 3, spin: 14, hold: 0.4 }),
    layer({ shape: 'mote', count: 16, colors: ['#ffffff', '#dbefff'], glow: 1.3, speed: [10, 45], drag: 2.4, gravity: -4, size: 3, hold: 0.2 }),
  ],
  lifetime: 1.5, scale: 1.4, flash: 2.5, flashColor: '#a8e4ff', sound: 'shatter',
}

/** A stone pest shot to pieces (#1892): the ice's shatter in the hall's grey stone and chalk. */
export const STONE_SHATTER_DEATH_STYLE: DeathStyle = {
  ...ICE_SHATTER_DEATH_STYLE,
  layers: ICE_SHATTER_DEATH_STYLE.layers.map((l) => ({ ...l, colors: ['#b4afa6', '#e8e4dc'] })),
}

/** Flash Freeze's kill (#1381): no burst, the enemy stands as ice; a breath of frost as it freezes. */
export const FREEZE_DEATH_LAYERS: readonly DeathLayer[] = [
  layer({ shape: 'mote', count: 18, colors: ['#ffffff', '#dbefff', '#a8e4ff'], glow: 1.4, speed: [10, 40], drag: 2.6, gravity: -6, size: 3.5, hold: 0.25 }),
]

/** A lava golem's death; the Titan's parts throw more of the same. */
export const LAVA_CHUNKS = (count: number) =>
  layer({ shape: 'chunk', count, colors: ['#1c1412', '#2e1c16', '#4a2414', '#ff6a10'], speed: [30, 80], up: 50, drag: 0.4, gravity: 130, size: 9, spin: 4, hold: 0.75 })
export const LAVA_SPARKS = (count: number) =>
  layer({ shape: 'spark', count, colors: ['#ff6a10', '#ffb030', '#ff3a08', '#fff0c0'], glow: 3.5, speed: [30, 130], up: 60, drag: 1.4, gravity: 120, size: 2.6, hold: 0.2 })

/** The High Striker's bell rung (#2009): a brass flash and a ring of sparks at the bell, seen from the lift. */
export const BELL_RING_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 24, colors: ['#fff4c0', '#ffd24a', '#e0a010'], glow: 5, speed: [60, 140], drag: 3, size: 2.2 }),
    layer({ shape: 'mote', count: 10, colors: ['#ffe680', '#fff4c0'], glow: 3, speed: [10, 40], drag: 2, size: 5, hold: 0.3 }),
  ],
  lifetime: 1.2, scale: 2, flash: 7, flashColor: '#ffd75a', sound: 'snap',
}

/** Ring the Bell's shells left unlit (#1368): the bell not rung, each fizzles on the battery in a grey puff and a few sparks. */
export const SHELL_FIZZLE_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 14, colors: ['#8a8d96', '#a4a7ae', '#6c6f78'], glow: 0.4, speed: [5, 25], drag: 2, gravity: -10, size: 7, hold: 0.4 }),
    layer({ shape: 'spark', count: 5, colors: ['#ffb020', '#ff6a10'], glow: 2, speed: [15, 45], drag: 3, size: 1.4 }),
  ],
  lifetime: 1, scale: 2, sound: 'snap',
}

export const GUARDIAN_STONE = ['#6f7a62', '#5e6853', '#8c876f', '#56702f']
export const STONE_CHUNKS = (count: number, size: number) =>
  layer({ shape: 'chunk', count, colors: GUARDIAN_STONE, speed: [30, 85], up: 60, drag: 0.4, gravity: 150, size, spin: 4, hold: 0.75 })
export const STONE_DUST = (count: number, size: number) =>
  layer({ shape: 'mote', count, colors: ['#b8b394', '#a39f84', '#8c876f', '#c9c3a6'], glow: 0.8, speed: [10, 60], up: 20, drag: 1.8, gravity: -6, size, hold: 0.5 })

/** The guardian crumbling: blocks and moss tumbling off it in a puff of stone dust. */
export const GUARDIAN_BREAK_DEATH_STYLE: DeathStyle = {
  layers: [STONE_CHUNKS(12, 11), STONE_DUST(40, 9)],
  lifetime: 2.6, scale: 6, sound: 'crunch',
}

/** The dust cloud its fall throws over the ride: big slow motes, no flash. */
export const GUARDIAN_DUST_CLOUD_DEATH_STYLE: DeathStyle = {
  layers: [STONE_DUST(48, 14)],
  lifetime: 3, scale: 5, sound: 'hiss',
}

export const DEATH_STYLES: Record<EnemyType, DeathStyle> = {
  balloon: {
    layers: BALLOON_POP(BALLOON_CONFETTI, ['#ffffff']),
    lifetime: 1.8, scale: 1, flash: 3, flashColor: '#ffffff', sound: 'pop',
  },
  // A bigger pop than a balloon's, its scraps hanging longer: the loose balloons fly out of it (#1608).
  balloonAnimal: {
    layers: BALLOON_POP(BALLOON_CONFETTI, ['#ffffff', '#ffe08a']),
    lifetime: 2.2, scale: 1.5, flash: 3, flashColor: '#ffffff', sound: 'pop',
  },
  crow: {
    layers: [
      layer({ shape: 'feather', count: 30, colors: ['#15151c', '#272a3a', '#3c3446'], glow: 1, speed: [25, 80], up: 10, drag: 3.2, gravity: 14, size: 7, spin: 7, hold: 0.65 }),
      layer({ shape: 'mote', count: 8, colors: ['#8a8590'], glow: 1, speed: [10, 40], drag: 3, gravity: -4, size: 2.5, hold: 0.1 }),
    ],
    lifetime: 2, scale: 1, sound: 'flutter',
  },
  // A thundercloud burst (#1173): a puff of white vapour, yellow sparks crackling out of it and a few grey wisps.
  stormPuff: {
    layers: [
      layer({ shape: 'mote', count: 26, colors: ['#ffffff', '#eef0f8', '#d8dbe8'], glow: 1.15, speed: [15, 65], up: 10, drag: 2.6, gravity: -4, size: 7, hold: 0.5 }),
      layer({ shape: 'spark', count: 14, colors: ['#ffd23a', '#fff4b0'], glow: 3, speed: [70, 140], drag: 3.5, size: 1.6 }),
      layer({ shape: 'mote', count: 6, colors: ['#5a5f7a', '#40435a'], glow: 1, speed: [10, 40], up: 6, drag: 2, gravity: -2, size: 6, hold: 0.4 }),
    ],
    lifetime: 1.9, scale: 1.3, flash: 6, flashColor: '#ffe27a', sound: 'zap',
  },
  // A sky manta shot down (#1344): it folds and drops into the clouds, a white puff where it was, teal and gold scraps falling
  // through the hole and its glowing wingtips sparking out.
  skyManta: {
    layers: [
      layer({ shape: 'mote', count: 22, colors: ['#ffffff', '#fff0e2', '#e8e2f0'], glow: 1.15, speed: [15, 60], up: 8, drag: 2.6, gravity: -3, size: 8, hold: 0.5 }),
      layer({ shape: 'chunk', count: 8, colors: ['#14606a', '#1d7a84', '#f2d68a'], speed: [15, 50], up: 5, drag: 0.5, gravity: 200, size: 7, spin: 5, hold: 0.8 }),
      layer({ shape: 'spark', count: 12, colors: ['#ffc93a', '#fff0b0'], glow: 2.6, speed: [40, 110], drag: 3, gravity: 60, size: 1.8 }),
    ],
    lifetime: 2.2, scale: 1.4, flash: 4, flashColor: '#ffd77a', sound: 'flutter',
  },
  toucan: {
    layers: [
      layer({ shape: 'feather', count: 24, colors: ['#141216', '#26222c', '#f7d43a'], glow: 1, speed: [25, 80], up: 10, drag: 3.2, gravity: 14, size: 7, spin: 7, hold: 0.65 }),
      layer({ shape: 'chunk', count: 6, colors: ['#ff8a1c', '#d42e2a'], speed: [30, 70], up: 30, drag: 0.8, gravity: 120, size: 4, spin: 9, hold: 0.5 }),
    ],
    lifetime: 2, scale: 1, sound: 'flutter',
  },
  // Shredded leaves (#1179): green blades and pink-red scraps of its mouth, a few white teeth.
  snapjaw: {
    layers: [
      layer({ shape: 'feather', count: 26, colors: ['#2f6a22', '#4f8f2e', '#9ccc3a'], glow: 1, speed: [25, 85], up: 25, drag: 3, gravity: 18, size: 7, spin: 8, hold: 0.65 }),
      layer({ shape: 'confetti', count: 12, colors: ['#e8325a', '#c4224a'], glow: 1.3, speed: [30, 80], up: 30, drag: 2.6, gravity: 40, size: 4, spin: 9, hold: 0.55 }),
      layer({ shape: 'chunk', count: 5, colors: ['#f6f2e4'], speed: [30, 70], up: 30, drag: 0.8, gravity: 120, size: 2.5, spin: 9, hold: 0.5 }),
    ],
    lifetime: 2, scale: 1.2, sound: 'snap',
  },
  // A puff of the temple's dust and its legs flung off (#1195): soft grey-tan puffs (#2124: unlit boxes this size read as
  // flat beige shards up close in the dark passage), its black legs and orange knees.
  templeSpider: {
    layers: [
      layer({ shape: 'dust', count: 10, colors: ['#a59c80', '#8c876f', '#c4bca0'], glow: 0.7, speed: [15, 50], up: 15, drag: 3, gravity: 6, size: 7, spin: 1, hold: 0.5 }),
      layer({ shape: 'chunk', count: 12, colors: ['#16141a', '#16141a', '#ff7a1a'], speed: [40, 95], up: 35, drag: 0.9, gravity: 110, size: 3, spin: 12, hold: 0.55 }),
    ],
    lifetime: 1.8, scale: 1.1, sound: 'snap',
  },
  skua: {
    layers: [
      layer({ shape: 'feather', count: 28, colors: ['#4a3122', '#2c1c13', '#f2ead8'], glow: 1, speed: [25, 80], up: 10, drag: 3.2, gravity: 14, size: 7, spin: 7, hold: 0.65 }),
      layer({ shape: 'mote', count: 8, colors: ['#bfb4a4'], glow: 1, speed: [10, 40], drag: 3, gravity: -4, size: 2.5, hold: 0.1 }),
    ],
    lifetime: 2, scale: 1, sound: 'flutter',
  },
  scorpion: {
    layers: [
      layer({ shape: 'chunk', count: 8, colors: ['#3a2416', '#7a4a22', '#c08a3a'], speed: [30, 80], up: 45, drag: 0.6, gravity: 160, size: 4, spin: 10, hold: 0.7 }),
      layer({ shape: 'dust', count: 8, colors: ['#e2c58f', '#c9a46a'], speed: [8, 35], up: 12, drag: 2, gravity: -3, size: 6, spin: 1, hold: 0.3 }),
      layer({ shape: 'drop', count: 14, colors: ['#d4ae74', '#c9a46a'], speed: [15, 50], up: 40, drag: 1, gravity: 140, size: 0.8, hold: 0.5 }),
    ],
    lifetime: 1.6, scale: 1, lift: 4, flash: 2, flashColor: '#ffc070', sound: 'crunch',
  },
  shark: {
    layers: [
      layer({ shape: 'drop', count: 36, colors: ['#ffffff', '#bff4ff', '#6fd8f0'], glow: 1.8, speed: [15, 60], up: 85, drag: 0.5, gravity: 150, size: 4, hold: 0.6 }),
      layer({ shape: 'mote', count: 12, colors: ['#e8fbff'], glow: 1.4, speed: [20, 50], drag: 3, size: 6, hold: 0.3 }),
    ],
    lifetime: 1.6, scale: 1, sound: 'splash',
  },
  jellyfish: {
    layers: [
      layer({ shape: 'mote', count: 42, colors: ['#ff7ae0', '#b47cff', '#7af0ff'], glow: 3, speed: [8, 45], drag: 1.6, gravity: -14, size: 3.2, hold: 0.35 }),
    ],
    lifetime: 2.2, scale: 1, flash: 4, flashColor: '#d58cff', sound: 'hiss',
  },
  flyingFish: {
    layers: [
      layer({ shape: 'drop', count: 24, colors: ['#ffffff', '#bff4ff'], glow: 1.8, speed: [15, 50], up: 60, drag: 0.5, gravity: 140, size: 3.5, hold: 0.6 }),
      layer({ shape: 'confetti', count: 12, colors: ['#d8e6f0', '#8fb6d0'], glow: 1.5, speed: [30, 70], drag: 2.5, gravity: 40, size: 3.5, spin: 12, hold: 0.5 }),
    ],
    lifetime: 1.4, scale: 1, sound: 'splash',
  },
  snowman: { layers: SNOW_CRUMBLE('#cfe0f4'), lifetime: 1.8, scale: 2, lift: 40, sound: 'crunch' },
  snowmanScout: { layers: SNOW_CRUMBLE('#8fd6ff'), lifetime: 1.6, scale: 1.5, lift: 28, sound: 'crunch' },
  snowmanBrute: { layers: SNOW_CRUMBLE('#a8b8cc'), lifetime: 2, scale: 2.6, lift: 55, sound: 'crunch' },
  emberWisp: {
    layers: [
      layer({ shape: 'spark', count: 44, colors: ['#ffd24a', '#ff8a1e', '#ff4a10'], glow: 4, speed: [40, 150], up: 30, drag: 2, gravity: 60, size: 2.4, hold: 0.1 }),
    ],
    lifetime: 1.2, scale: 1, flash: 6, flashColor: '#ff9a30', sound: 'hiss',
  },
  fireImp: {
    layers: [
      layer({ shape: 'spark', count: 36, colors: ['#ff3a1a', '#ff7a1a', '#ffd04a'], glow: 3.5, speed: [30, 130], up: 20, drag: 2.2, gravity: 40, size: 2.6, hold: 0.1 }),
      layer({ shape: 'mote', count: 10, colors: ['#2a1a18', '#3e2a24'], glow: 1, speed: [10, 40], drag: 2, gravity: -20, size: 5, hold: 0.3 }),
    ],
    lifetime: 1.4, scale: 1.2, lift: 6, flash: 7, flashColor: '#ff5a20', sound: 'hiss',
  },
  lavaGolem: {
    layers: [LAVA_CHUNKS(5), LAVA_SPARKS(38)],
    lifetime: 1.8, scale: 2.4, lift: 100, flash: 8, flashColor: '#ff6a20', sound: 'crunch',
  },
  infernalDrake: {
    layers: [
      layer({ ...FIRE, count: 26, colors: ['#ff3a10', '#ff9a20'] }),
      layer({ shape: 'chunk', count: 4, colors: ['#3a0e0a', '#5a1a10'], speed: [15, 45], drag: 0.3, gravity: 120, size: 6, spin: 5, hold: 0.8 }),
      layer({ shape: 'mote', count: 18, colors: ['#262222', '#3a3434'], glow: 1, speed: [10, 40], drag: 1.2, gravity: -22, size: 5, hold: 0.4 }),
    ],
    lifetime: 2.2, scale: 2.5, flash: 9, flashColor: '#ff6a20', sound: 'hiss',
  },
  // A chalk puff (#453): no lit chunks, nothing falls off the wall.
  climber: {
    layers: [
      layer({ shape: 'mote', count: 38, colors: ['#ffffff', '#efeee8', '#dcdad2'], glow: 1.15, speed: [12, 60], up: 12, drag: 2.6, gravity: 6, size: 6, hold: 0.5 }),
      layer({ shape: 'confetti', count: 8, colors: ['#ff7a1a', '#19c8e0'], glow: 1.4, speed: [30, 70], up: 20, drag: 2.8, gravity: 30, size: 3, spin: 8, hold: 0.5 }),
    ],
    lifetime: 2, scale: 1.4, sound: 'chalk',
  },
  // A toy pop (#515): a soft grey puff and a few tufts of fur, nothing graphic.
  rat: {
    layers: [
      layer({ shape: 'mote', count: 24, colors: ['#e6e0d8', '#c8c0b6'], glow: 1.1, speed: [15, 55], up: 15, drag: 2.8, gravity: 4, size: 5, hold: 0.4 }),
      layer({ shape: 'feather', count: 12, colors: ['#6b6058', '#8a7e74', '#a39589'], glow: 1, speed: [25, 70], up: 30, drag: 3, gravity: 30, size: 4, spin: 8, hold: 0.6 }),
      layer({ shape: 'spark', count: 6, colors: ['#ffffff'], glow: 3, speed: [60, 110], drag: 4, size: 1.4 }),
    ],
    lifetime: 1.6, scale: 1, lift: 8, sound: 'squeak',
  },
  // The climber's chalk-puff family, greyer and fuller: dust and chalk, a few drifting fluff tufts.
  dustBunny: {
    layers: [
      layer({ shape: 'mote', count: 36, colors: [DUST_LIGHT, DUST_GREY, DUST_CHALK], glow: 1.1, speed: [12, 55], up: 8, drag: 2.4, gravity: 3, size: 7, hold: 0.5 }),
      layer({ shape: 'feather', count: 8, colors: [DUST_DARK, DUST_GREY], glow: 1, speed: [20, 50], up: 20, drag: 3, gravity: 12, size: 4, spin: 6, hold: 0.6 }),
    ],
    lifetime: 2.2, scale: 1.3, sound: 'chalk',
  },
  // A pop of its wings (#516): spotted beige flakes and red ones, black specks, and a red flash.
  lanternfly: {
    layers: [
      layer({ shape: 'confetti', count: 14, colors: ['#c9b8a0', '#b3a288', '#7d756a'], glow: 1.1, speed: [30, 80], up: 20, drag: 2.6, gravity: 40, size: 4, spin: 9, hold: 0.6 }),
      layer({ shape: 'confetti', count: 10, colors: ['#d8282a', '#f03a2a', '#f2efe6'], glow: 1.5, speed: [35, 90], up: 25, drag: 2.6, gravity: 40, size: 3.5, spin: 10, hold: 0.6 }),
      layer({ shape: 'mote', count: 10, colors: ['#141212', '#2a2522'], glow: 1, speed: [20, 60], drag: 3, gravity: 20, size: 2.5, hold: 0.4 }),
      layer({ shape: 'spark', count: 8, colors: ['#ff5a4a'], glow: 3, speed: [60, 120], drag: 4, size: 1.4 }),
    ],
    lifetime: 1.7, scale: 1, flash: 5, flashColor: '#ff3a2a', sound: 'snap',
  },
  // A short-out: cyan sparks, a magenta spit off its tail light and dark gunmetal chunks falling.
  hoverDrone: {
    layers: [
      layer({ shape: 'spark', count: 34, colors: ['#2ee8ff', '#9af4ff', '#ffffff'], glow: 4, speed: [50, 160], up: 20, drag: 2.4, gravity: 50, size: 2.2, hold: 0.1 }),
      layer({ shape: 'chunk', count: 9, colors: ['#2a2e3a', '#3c4354', '#1a1d26'], speed: [30, 85], up: 40, drag: 0.6, gravity: 160, size: 5, spin: 9, hold: 0.7 }),
      layer({ shape: 'spark', count: 6, colors: ['#ff2fb0'], glow: 3, speed: [40, 100], drag: 3, size: 1.6 }),
    ],
    lifetime: 1.5, scale: 1, flash: 6, flashColor: '#2ee8ff', sound: 'snap',
  },
  // A sign shatter (#963): magenta shards of its lit face and dark frame chunks falling.
  billboardBot: {
    layers: [
      layer({ shape: 'confetti', count: 22, colors: ['#ff2fb0', '#ff7ad2', '#ffd0ef'], glow: 2.4, speed: [50, 140], up: 30, drag: 2, gravity: 120, size: 4.5, spin: 12, hold: 0.5 }),
      layer({ shape: 'chunk', count: 8, colors: ['#2a2e3a', '#3c4354', '#14161e'], speed: [25, 70], up: 30, drag: 0.6, gravity: 170, size: 5.5, spin: 8, hold: 0.7 }),
    ],
    lifetime: 1.6, scale: 1, flash: 6, flashColor: '#ff2fb0', sound: 'shatter',
  },
  // A kite torn apart (#1172): red and yellow sail scraps fluttering down, the spars and the raider's coat falling.
  kiteRaider: {
    layers: [
      layer({ shape: 'confetti', count: 26, colors: ['#d8262c', '#ffe08a', '#ff5a4a'], glow: 1, speed: [30, 100], up: 20, drag: 2.8, gravity: 30, size: 6, spin: 9, hold: 0.6 }),
      layer({ shape: 'chunk', count: 7, colors: ['#3a2418', '#1d2850'], speed: [25, 70], up: 30, drag: 0.6, gravity: 150, size: 5, spin: 8, hold: 0.7 }),
    ],
    lifetime: 2, scale: 1, sound: 'flutter',
  },
  // A bat burst (#1184): red embers from its eyes and wing bones, dark wing scraps fluttering down.
  bat: {
    layers: [
      layer({ shape: 'spark', count: 16, colors: ['#ff2a2a', '#ff6a4a', '#ffb0a0'], glow: 2.2, speed: [60, 150], up: 20, drag: 2.4, gravity: 40, size: 2.4, hold: 0.4 }),
      layer({ shape: 'confetti', count: 14, colors: ['#2c1430', '#4a2244'], glow: 0, speed: [25, 80], up: 15, drag: 2.8, gravity: 40, size: 6, spin: 9, hold: 0.6 }),
    ],
    lifetime: 1.6, scale: 1, flash: 4, flashColor: '#ff3a2a', sound: 'flutter',
  },
  // A ghost lantern snuffed out (#1338): its cold green flame rising away as a wisp, glass shards and dark iron falling.
  ghostLantern: {
    layers: [
      layer({ shape: 'mote', count: 18, colors: ['#7dffb0', '#b8ffd8', '#4fc888'], glow: 2, speed: [10, 45], up: 25, drag: 2, gravity: -45, size: 5, hold: 0.4 }),
      layer({ shape: 'spark', count: 10, colors: ['#7dffb0', '#e0fff0'], glow: 2.6, speed: [50, 120], drag: 3, size: 1.8, hold: 0.1 }),
      layer({ shape: 'chunk', count: 7, colors: ['#2a2e2c', '#3c4440', '#9fe8c0'], speed: [25, 70], up: 20, drag: 0.6, gravity: 160, size: 4.5, spin: 8, hold: 0.6 }),
    ],
    lifetime: 1.8, scale: 1, flash: 4, flashColor: '#7dffb0', sound: 'hiss',
  },
  // A skeleton miner shot (#1339): its bones scatter, rib and skull chunks tumbling down, rock dust off the cart, a
  // spark or two off the headlamp (its flame lifts out as a ghost lantern, `SkeletonMiner.tsx`).
  skeletonMiner: {
    layers: [
      layer({ shape: 'chunk', count: 8, colors: ['#e8e0cc', '#d8ccb0', '#f4eee0'], speed: [40, 110], up: 45, drag: 0.5, gravity: 170, size: 4.5, spin: 10, hold: 0.8 }),
      layer({ shape: 'chunk', count: 4, colors: ['#4a3a2c', '#2a2624'], speed: [30, 80], up: 35, drag: 0.6, gravity: 170, size: 5, spin: 7, hold: 0.6 }),
      layer({ shape: 'mote', count: 12, colors: ['#8a7a6a', '#5a4a40'], glow: 0, speed: [15, 45], up: 10, drag: 2.5, gravity: -10, size: 7, hold: 0.5 }),
      layer({ shape: 'spark', count: 8, colors: ['#ffd84a', '#fff0b0'], glow: 2.4, speed: [50, 120], drag: 3, size: 1.8, hold: 0.1 }),
    ],
    lifetime: 1.8, scale: 1, flash: 3, flashColor: '#ffd84a', sound: 'crunch',
  },
  // A repair drone shorting out (#1613): orange sparks and dark chunks falling (`RepairDrone.tsx` adds its welder's spit).
  repairDrone: {
    layers: [
      layer({ shape: 'spark', count: 30, colors: [REPAIR_GLOW, '#ffc27a', '#ffffff'], glow: 4, speed: [50, 150], up: 20, drag: 2.4, gravity: 50, size: 2.1, hold: 0.1 }),
      layer({ shape: 'chunk', count: 7, colors: [REPAIR_BODY, '#3c4354', '#1a1d26'], speed: [30, 85], up: 40, drag: 0.6, gravity: 160, size: 4.5, spin: 9, hold: 0.7 }),
    ],
    lifetime: 1.5, scale: 1, flash: 6, flashColor: REPAIR_GLOW, sound: 'snap',
  },
}

/** Particles a style puts in each of the pool's meshes. */
export function styleCounts(style: DeathStyle): Record<ParticleSetName, number> {
  const counts = { glow: 0, chunks: 0, dust: 0 }
  for (const l of style.layers) counts[particleSet(l)] += l.count
  return counts
}
